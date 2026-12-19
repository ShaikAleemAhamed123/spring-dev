#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"
require "net/http"
require "uri"
require_relative "helpers"

# Render API operations used by .github/workflows/render-deploy.yml.
# Each subcommand performs one logical deployment step and exposes outputs via
# GITHUB_OUTPUT so the workflow stays readable.
module RenderDeploy
  class Error < StandardError; end

  SECRET_PREFIX = "SYNC_SECRET_"

  module_function

  def write_output(key, value)
    path = ENV["GITHUB_OUTPUT"].to_s
    if path.empty?
      puts "#{key}=#{value}"
    else
      File.open(path, "a") { |file| file.puts("#{key}=#{value}") }
    end
  end

  def api_key!
    key = ENV["RENDER_API_KEY"].to_s.strip
    raise Error, "RENDER_API_KEY is required" if key.empty?

    key
  end

  def target_env
    env = ENV["TARGET_ENV"].to_s.strip
    env.empty? ? "dev" : env
  end

  def render_request(method, path, api_key, body = nil)
    uri = URI("https://api.render.com/v1#{path}")
    klass = case method
            when :get then Net::HTTP::Get
            when :post then Net::HTTP::Post
            when :put then Net::HTTP::Put
            else raise Error, "Unsupported Render API method: #{method}"
            end
    request = klass.new(uri)
    request["Authorization"] = "Bearer #{api_key}"
    request["Accept"] = "application/json"
    if body
      request["Content-Type"] = "application/json"
      request.body = JSON.generate(body)
    end
    response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) { |http| http.request(request) }
    unless response.is_a?(Net::HTTPSuccess)
      raise Error, "Render API #{method.upcase} #{path} failed (#{response.code}): #{response.body}"
    end

    JSON.parse(response.body)
  end

  def resolve_blueprint_path(input, env, override)
    override = override.to_s.strip
    return override unless override.empty?

    candidate = "render/generated-blueprints/#{env}/#{input}.yaml"
    return candidate if File.exist?(candidate)

    Dir.glob("render/generated-blueprints/#{env}/*.yaml").sort.find do |path|
      cfg = RenderHelpers.load_yaml(path)
      Array(cfg["services"]).any? { |svc| svc["name"] == input }
    end
  end

  def load_service(blueprint_path, input)
    blueprint = RenderHelpers.load_yaml(blueprint_path)
    services = Array(blueprint["services"])
    svc = services.find do |candidate|
      candidate["name"] == input ||
        candidate["rootDir"] == input ||
        (candidate["dockerfilePath"] && candidate["dockerfilePath"].sub(%r{\A\./}, "").start_with?("#{input}/")) ||
        (candidate.dig("image", "url") && candidate.dig("image", "url").split(":").first.end_with?("/#{input.downcase}"))
    end
    raise Error, "Service #{input} not found in #{blueprint_path}" unless svc

    [blueprint, svc]
  end

  def cmd_resolve_target
    input = ENV.fetch("INPUT_SERVICE").to_s.strip
    raise Error, "Render service input is required" if input.empty?

    env = target_env
    blueprint_path = resolve_blueprint_path(input, env, ENV["BLUEPRINT_PATH_OVERRIDE"])
    unless blueprint_path && File.exist?(blueprint_path)
      raise Error, "Render blueprint not found for service '#{input}' in environment '#{env}' " \
                   "(expected render/generated-blueprints/#{env}/#{input}.yaml or a matching service name)"
    end

    _blueprint, svc = load_service(blueprint_path, input)
    service_name = svc["name"].to_s
    raise Error, "Service #{input} in #{blueprint_path} has no Render name" if service_name.empty?

    write_output("blueprint_path", blueprint_path)
    write_output("service_name", service_name)
    puts "Resolved Render target: #{service_name} (#{blueprint_path})"
  end

  def cmd_resolve_service_id
    api_key = api_key!
    service_name = ENV.fetch("SERVICE_NAME")
    encoded = URI.encode_www_form_component(service_name)
    services = render_request(:get, "/services?name=#{encoded}&limit=20", api_key)
    match = services.find { |item| item.dig("service", "name") == service_name }
    unless match
      raise Error, "Render service not found: #{service_name} (from #{ENV["BLUEPRINT_PATH"]})"
    end

    service_id = match.dig("service", "id")
    write_output("service_id", service_id)
    puts "Found Render service #{service_name} (#{service_id})"
  end

  def cmd_sync_env
    api_key = api_key!
    blueprint_path = ENV.fetch("BLUEPRINT_PATH")
    service_name = ENV.fetch("SERVICE_NAME")
    service_id = ENV.fetch("SERVICE_ID")
    blueprint, svc = load_service(blueprint_path, service_name)

    env_groups = {}
    Array(blueprint["envVarGroups"]).each do |group|
      env_groups[group["name"]] = Array(group["envVars"]) if group["name"]
    end
    svc_env_vars = Array(svc["envVars"]).flat_map do |env_var|
      env_var["fromGroup"] ? Array(env_groups[env_var["fromGroup"]]) : [env_var]
    end
    blueprint_values = svc_env_vars.each_with_object({}) do |env_var, acc|
      next unless env_var.is_a?(Hash) && env_var["key"] && env_var.key?("value")

      acc[env_var["key"]] = env_var["value"].to_s
    end

    gh_secrets = ENV.each_with_object({}) do |(key, value), acc|
      next unless key.start_with?(SECRET_PREFIX)

      acc[key.delete_prefix(SECRET_PREFIX)] = value
    end
    explicit_keys = ENV["SECRET_KEYS"].to_s.split(",").map(&:strip).reject(&:empty?)
    sync_false_keys = svc_env_vars.select { |env_var| env_var.is_a?(Hash) && env_var["sync"] == false }.map { |env_var| env_var["key"] }
    requested_keys = (sync_false_keys + explicit_keys).uniq
    requested_keys.each do |key|
      next if gh_secrets.key?(key)

      puts "::warning::Secret #{key} is declared for #{service_name} but not mapped in render-deploy.yml env (add #{SECRET_PREFIX}#{key})"
    end

    keys_to_sync = requested_keys.select { |key| gh_secrets[key] && !gh_secrets[key].empty? }
    return if blueprint_values.empty? && keys_to_sync.empty?

    existing = render_request(:get, "/services/#{service_id}/env-vars?limit=100", api_key)
    merged = {}
    existing.each do |item|
      env_var = item["envVar"] || item
      merged[env_var["key"]] = env_var["value"] if env_var["key"]
    end
    before = merged.dup
    blueprint_values.each { |key, value| merged[key] = value }
    keys_to_sync.each { |key| merged[key] = gh_secrets[key] }

    if merged != before
      payload = merged.map { |key, value| { "key" => key, "value" => value } }
      render_request(:put, "/services/#{service_id}/env-vars", api_key, payload)
      puts "Synced env var(s) to #{service_name}: blueprint=[#{blueprint_values.keys.join(", ")}] secrets=[#{keys_to_sync.join(", ")}]"
    else
      puts "Env var(s) already up to date for #{service_name}"
    end
  end

  def build_deploy_payload(svc, env, tag)
    payload = {}
    image_url = svc.dig("image", "url").to_s
    if svc["runtime"] == "image" && !image_url.empty?
      last_slash = image_url.rindex("/") || -1
      colon_index = image_url.rindex(":")
      if colon_index && colon_index > last_slash
        base_image = image_url[0...colon_index]
        declared_tag = image_url[(colon_index + 1)..]
      else
        base_image = image_url
        declared_tag = ""
      end
      default_tag = declared_tag.empty? ? env : declared_tag
      resolved_tag = tag.empty? ? default_tag : tag
      payload["imageUrl"] = "#{base_image}:#{resolved_tag}"
    elsif !tag.empty?
      payload["commitId"] = tag
    end
    payload
  end

  def cmd_trigger_deploy
    service_name = ENV.fetch("SERVICE_NAME")
    deploy_enabled = ENV.fetch("DEPLOY", "true").to_s.strip.downcase == "true"
    unless deploy_enabled
      puts "Skipped Render deploy trigger for #{service_name} (deploy=false); env vars and secrets are synced"
      return
    end

    api_key = api_key!
    blueprint_path = ENV.fetch("BLUEPRINT_PATH")
    service_id = ENV.fetch("SERVICE_ID")
    _blueprint, svc = load_service(blueprint_path, service_name)
    payload = build_deploy_payload(svc, target_env, ENV["IMAGE_TAG"].to_s)
    deploy = render_request(:post, "/services/#{service_id}/deploys", api_key, payload)
    puts "Triggered Render deploy for #{service_name} (#{service_id}) from #{blueprint_path}: deploy #{deploy["id"]}"
  end

  COMMANDS = {
    "resolve-target" => :cmd_resolve_target,
    "resolve-service-id" => :cmd_resolve_service_id,
    "sync-env" => :cmd_sync_env,
    "trigger-deploy" => :cmd_trigger_deploy,
  }.freeze

  def main
    command = ARGV.shift
    unless COMMANDS.key?(command)
      raise Error, "Usage: ruby render/deploy.rb <#{COMMANDS.keys.join("|")}>"
    end
    raise Error, "Unexpected arguments: #{ARGV.join(" ")}" unless ARGV.empty?

    send(COMMANDS.fetch(command))
  rescue Error, RenderHelpers::RenderError => e
    warn "ERROR: #{e.message}"
    exit 1
  end
end

RenderDeploy.main if $PROGRAM_NAME == __FILE__
