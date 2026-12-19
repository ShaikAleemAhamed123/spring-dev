#!/usr/bin/env ruby
# frozen_string_literal: true

require "fileutils"
require_relative "helpers"

ROOT = RenderHelpers::ROOT
VALUES_DIR = RenderHelpers::VALUES_DIR
GENERATED_BLUEPRINTS_DIR = RenderHelpers::GENERATED_BLUEPRINTS_DIR
RenderError = RenderHelpers::RenderError

def relative(path)
  RenderHelpers.relative(path)
end

def load_yaml(path)
  RenderHelpers.load_yaml(path)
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

      RenderHelpers.validate_service!(service_id, path, values)
      loaded[service_id] = values
    end

    duplicate_names = result[env].values.map { |values| values["name"] }.tally.select { |_name, count| count > 1 }.keys
    raise RenderError, "Duplicate Render service name(s) in #{env}: #{duplicate_names.join(", ")}" unless duplicate_names.empty?
  end
end

def render_all(services)
  services.each_with_object({}) do |(env, env_services), expected|
    env_services.each do |service_id, values|
      rendered = RenderHelpers.build_blueprint_yaml(env, service_id, values)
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
  RenderHelpers.validate_secret_mappings!(services)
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
