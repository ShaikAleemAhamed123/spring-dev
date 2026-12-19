#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"
require "net/http"
require "uri"
require "yaml"

# Resolves perf base URLs from Render (or BASE_URL_OVERRIDE) and emits a JSON map.
services = JSON.parse(ENV.fetch("SERVICES_JSON"))
override = ENV["BASE_URL_OVERRIDE"].to_s.strip
api_key = ENV["RENDER_API_KEY"].to_s.strip
urls = {}

services.each do |svc|
  base_url = override
  if base_url.empty? && !api_key.empty?
    blueprint_path = "render/generated-blueprints/perf/#{svc}.yaml"
    blueprint = File.exist?(blueprint_path) ? (YAML.load_file(blueprint_path) || {}) : {}
    cfg = Array(blueprint["services"]).first
    if cfg
      uri = URI("https://api.render.com/v1/services?name=#{URI.encode_www_form_component(cfg["name"])}&limit=20")
      request = Net::HTTP::Get.new(uri)
      request["Authorization"] = "Bearer #{api_key}"
      request["Accept"] = "application/json"
      response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) { |http| http.request(request) }
      if response.is_a?(Net::HTTPSuccess)
        match = JSON.parse(response.body).find { |item| item.dig("service", "name") == cfg["name"] }
        base_url = match&.dig("service", "serviceDetails", "url").to_s
      end
    end
  end
  urls[svc] = base_url.to_s
end

File.open(ENV.fetch("GITHUB_OUTPUT"), "a") do |file|
  file.puts("service_urls=#{JSON.generate(urls)}")
end
puts JSON.pretty_generate(urls)
