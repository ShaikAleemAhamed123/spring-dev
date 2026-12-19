#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"
require "yaml"
require "fileutils"

ROOT = File.expand_path("..", __dir__)
VALUES_DIR = File.join(ROOT, "render", "values")
GENERATED_BLUEPRINTS_DIR = File.join(ROOT, "render", "generated-blueprints")
RENDER_DEPLOY_WORKFLOW = File.join(ROOT, ".github", "workflows", "render-deploy.yml")

ALLOWED_KEYS = %w[name runtime plan image healthCheckPath publicEnvVars secretEnvVars].freeze
REQUIRED_KEYS = %w[name image healthCheckPath].freeze
ENV_KEY_PATTERN = /\A[A-Za-z_][A-Za-z0-9_]*\z/
SERVICE_NAME_PATTERN = /\A[a-z0-9][a-z0-9-]*\z/

class RenderError < StandardError; end

def relative(path)
  path.delete_prefix("#{ROOT}/")
end

def load_yaml(path)
  YAML.safe_load(File.read(path), permitted_classes: [], aliases: false) || {}
rescue Psych::SyntaxError => e
  raise RenderError, "Invalid YAML in #{relative(path)}: #{e.message}"
end

def values_files_by_env
  raise RenderError, "Missing values directory: #{relative(VALUES_DIR)}" unless Dir.exist?(VALUES_DIR)

  envs = Dir.children(VALUES_DIR).select { |entry| File.directory?(File.join(VALUES_DIR, entry)) }.sort
  raise RenderError, "No environment values directories under #{relative(VALUES_DIR)}" if envs.empty?

  envs.each_with_object({}) do |env, result|
    files = Dir.glob(File.join(VALUES_DIR, env, "*.yaml")).sort
    raise RenderError, "No service values files under #{relative(File.join(VALUES_DIR, env))}" if files.empty?

    result[env] = files.each_with_object({}) do |path, services|
      services[File.basename(path, ".yaml")] = path
    end
  end
end

def validate_service!(service_id, path, values)
  errors = []
  unknown_keys = values.keys - ALLOWED_KEYS
  errors << "unknown key(s): #{unknown_keys.join(", ")}" unless unknown_keys.empty?
  missing_keys = REQUIRED_KEYS - values.keys
  errors << "missing required key(s): #{missing_keys.join(", ")}" unless missing_keys.empty?

  name = values["name"]
  errors << "name must be a lowercase Render service name" unless name.is_a?(String) && name.match?(SERVICE_NAME_PATTERN)

  runtime = values["runtime"] || "image"
  errors << "runtime must be \"image\"" unless runtime == "image"

  plan = values["plan"] || "free"
  errors << "plan must be a non-empty string" unless plan.is_a?(String) && !plan.strip.empty?

  image = values["image"]
  if image.is_a?(String) && image.match?(%r{\A[^/\s]+/.+:[^/:\s]+\z})
    image_name = image.split("/").last.split(":").first
    errors << "image basename must match service folder #{service_id.inspect} (got #{image_name.inspect})" unless image_name == service_id
  else
    errors << "image must be a container image URL with an explicit tag"
  end

  health_path = values["healthCheckPath"]
  errors << "healthCheckPath must start with /" unless health_path.is_a?(String) && health_path.start_with?("/")

  public_env = values["publicEnvVars"] || {}
  unless public_env.is_a?(Hash)
    errors << "publicEnvVars must be a mapping"
    public_env = {}
  end
  public_env.each do |key, value|
    errors << "invalid public env var key #{key.inspect}" unless key.is_a?(String) && key.match?(ENV_KEY_PATTERN)
    errors << "public env var #{key} must have a string value" unless value.is_a?(String)
  end

  secret_env = values["secretEnvVars"] || []
  unless secret_env.is_a?(Array) && secret_env.all? { |key| key.is_a?(String) }
    errors << "secretEnvVars must be a list of env var names"
    secret_env = []
  end
  secret_env.each do |key|
    errors << "invalid secret env var key #{key.inspect}" unless key.match?(ENV_KEY_PATTERN)
  end
  duplicate_secrets = secret_env.tally.select { |_key, count| count > 1 }.keys
  errors << "duplicate secretEnvVars key(s): #{duplicate_secrets.join(", ")}" unless duplicate_secrets.empty?
  overlap = public_env.keys & secret_env
  errors << "env var(s) declared as both public and secret: #{overlap.join(", ")}" unless overlap.empty?

  return if errors.empty?

  raise RenderError, "Invalid values in #{relative(path)}:\n  - #{errors.join("\n  - ")}"
end

def load_services
  files_by_env = values_files_by_env
  service_sets = files_by_env.transform_values(&:keys)
  reference_env, reference_services = service_sets.first
  service_sets.each do |env, services|
    next if services == reference_services

    missing = reference_services - services
    extra = services - reference_services
    details = []
    details << "missing #{missing.join(", ")}" unless missing.empty?
    details << "unexpected #{extra.join(", ")}" unless extra.empty?
    raise RenderError, "Service values mismatch in #{env} compared with #{reference_env}: #{details.join("; ")}"
  end

  files_by_env.each_with_object({}) do |(env, services), result|
    result[env] = services.each_with_object({}) do |(service_id, path), loaded|
      values = load_yaml(path)
      raise RenderError, "Expected a mapping in #{relative(path)}" unless values.is_a?(Hash)

      validate_service!(service_id, path, values)
      loaded[service_id] = values
    end

    duplicate_names = result[env].values.map { |values| values["name"] }.tally.select { |_name, count| count > 1 }.keys
    raise RenderError, "Duplicate Render service name(s) in #{env}: #{duplicate_names.join(", ")}" unless duplicate_names.empty?
  end
end

def validate_secret_mappings!(services)
  unless File.exist?(RENDER_DEPLOY_WORKFLOW)
    raise RenderError, "Missing workflow: #{relative(RENDER_DEPLOY_WORKFLOW)}"
  end

  workflow = File.read(RENDER_DEPLOY_WORKFLOW)
  secret_keys = services.values.flat_map(&:values).flat_map { |values| values["secretEnvVars"] || [] }.uniq.sort
  missing = secret_keys.reject { |key| workflow.match?(/^\s*SYNC_SECRET_#{Regexp.escape(key)}:\s*\$?\{\{/) }
  return if missing.empty?

  raise RenderError, "Secret key(s) missing explicit SYNC_SECRET_<KEY> mapping in #{relative(RENDER_DEPLOY_WORKFLOW)}: #{missing.join(", ")}"
end

def build_env_vars(values)
  public_env = values["publicEnvVars"] || {}
  secret_env = values["secretEnvVars"] || []
  public_env.map { |key, value| { "key" => key, "value" => value } } +
    secret_env.map { |key| { "key" => key } }
end

def build_blueprint_yaml(env, service_id, values)
  env_vars = build_env_vars(values)
  lines = [
    "# DO NOT EDIT BY HAND - generated from render/values/#{env}/#{service_id}.yaml by `ruby render/render.rb`.",
    "services:",
    "  - type: web",
    "    name: #{values.fetch("name")}",
    "    runtime: #{values.fetch("runtime", "image")}",
    "    plan: #{values.fetch("plan", "free")}",
    "    image:",
    "      url: #{values.fetch("image")}",
    "    healthCheckPath: #{values.fetch("healthCheckPath")}",
  ]
  if env_vars.empty?
    lines << "    envVars: []"
  else
    lines << "    envVars:"
    env_vars.each do |env_var|
      lines << "      - key: #{env_var.fetch("key")}"
      if env_var.key?("value")
        lines << "        value: #{env_var.fetch("value").to_json}"
      else
        lines << "        sync: false"
      end
    end
  end
  "#{lines.join("\n")}\n"
end

def render_all(services)
  services.each_with_object({}) do |(env, env_services), expected|
    env_services.each do |service_id, values|
      rendered = build_blueprint_yaml(env, service_id, values)
      # Sanity-check that the generated document is valid YAML with a single service.
      parsed = YAML.safe_load(rendered, permitted_classes: [], aliases: false)
      services_list = parsed.is_a?(Hash) ? parsed["services"] : nil
      unless services_list.is_a?(Array) && services_list.length == 1
        raise RenderError, "Generated blueprint for #{service_id} must contain exactly one Render service"
      end

      expected[[env, service_id]] = rendered
    end
  end
end

def check_mode(services, expected)
  errors = []
  expected.each do |(env, service_id), content|
    path = File.join(GENERATED_BLUEPRINTS_DIR, env, "#{service_id}.yaml")
    if !File.exist?(path)
      errors << "missing #{relative(path)} (run `ruby render/render.rb`)"
    elsif File.read(path) != content
      errors << "outdated #{relative(path)} (run `ruby render/render.rb`)"
    end
  end

  Dir.glob(File.join(GENERATED_BLUEPRINTS_DIR, "*", "*.yaml")).sort.each do |path|
    env = File.basename(File.dirname(path))
    service_id = File.basename(path, ".yaml")
    errors << "unexpected #{relative(path)} (no matching values file)" unless expected.key?([env, service_id])
  end

  if errors.empty?
    puts "Render blueprints are up to date (#{expected.length} across #{services.length} environment(s))."
  else
    raise RenderError, "Render blueprint validation failed:\n  - #{errors.join("\n  - ")}"
  end
end

def render_mode(services, expected)
  changed = 0
  expected.each do |(env, service_id), content|
    path = File.join(GENERATED_BLUEPRINTS_DIR, env, "#{service_id}.yaml")
    FileUtils.mkdir_p(File.dirname(path))
    next if File.exist?(path) && File.read(path) == content

    File.write(path, content)
    changed += 1
  end

  Dir.glob(File.join(GENERATED_BLUEPRINTS_DIR, "*", "*.yaml")).sort.each do |path|
    env = File.basename(File.dirname(path))
    service_id = File.basename(path, ".yaml")
    next if expected.key?([env, service_id])

    FileUtils.rm_f(path)
    changed += 1
  end

  puts "Rendered #{expected.length} Render blueprint(s) across #{services.length} environment(s); #{changed} file(s) changed."
end

def main
  mode = ARGV.shift || "render"
  unless %w[render check].include?(mode)
    warn "Usage: ruby render/render.rb [render|check]"
    exit 1
  end
  raise RenderError, "Unexpected arguments: #{ARGV.join(" ")}" unless ARGV.empty?

  services = load_services
  validate_secret_mappings!(services)
  expected = render_all(services)

  if mode == "check"
    check_mode(services, expected)
  else
    render_mode(services, expected)
  end
rescue RenderError => e
  warn "ERROR: #{e.message}"
  exit 1
end

main if $PROGRAM_NAME == __FILE__
