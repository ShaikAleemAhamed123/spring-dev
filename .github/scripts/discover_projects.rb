#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"
require "yaml"

# Resolves selected services for the Monorepo Pipeline and emits build matrices.
target = ENV["TARGET_SERVICE"].to_s.strip
target_env = ENV.fetch("TARGET_ENV").strip
values_dir = "render/values/#{target_env}"
generated_blueprints_dir = "render/generated-blueprints/#{target_env}"
abort("Render environment not found: #{target_env}") unless Dir.exist?(values_dir) && Dir.exist?(generated_blueprints_dir)

deployable = Dir.glob("#{values_dir}/*.yaml").map { |path| File.basename(path, ".yaml") }.uniq.sort
abort("No Render service values found for #{target_env}") if deployable.empty?
missing_generated_blueprints = deployable.reject { |service| File.exist?("#{generated_blueprints_dir}/#{service}.yaml") }
abort("Missing Render blueprint(s) for #{target_env}: #{missing_generated_blueprints.join(", ")}") unless missing_generated_blueprints.empty?

generated_blueprint_names = {}
deployable.each do |service|
  cfg = YAML.load_file("#{generated_blueprints_dir}/#{service}.yaml") || {}
  svc = Array(cfg["services"]).first || {}
  generated_blueprint_names[svc["name"]] = service if svc["name"]
end

run_all = target.empty? || target == "all" || target == "."
requested = run_all ? deployable : target.split(/[,\s]+/).reject(&:empty?)
selected = requested.map { |item| deployable.include?(item) ? item : (generated_blueprint_names[item] || item) }.uniq
missing = selected - deployable
abort("Render service(s) not found for #{target_env}: #{missing.join(", ")} (available: #{deployable.join(", ")})") unless missing.empty?
unknown_folders = selected.reject { |service| Dir.exist?(service) }
abort("Service folder not found: #{unknown_folders.join(", ")}") unless unknown_folders.empty?

maven_modules = []
if File.exist?("pom.xml")
  pom_xml = File.read("pom.xml").gsub(/<!--.*?-->/m, "")
  maven_modules = pom_xml.scan(%r{<module>([^<]+)</module>}).flatten.map(&:strip)
end
standalone_poms = Dir.glob("*/pom.xml").map { |path| File.dirname(path) }
all_maven = (maven_modules + standalone_poms).uniq.select { |dir| File.exist?(File.join(dir, "pom.xml")) }
all_node = Dir.glob("*/package.json").map { |path| File.dirname(path) }.uniq.sort

selected_maven = run_all ? all_maven : selected.select { |dir| File.exist?(File.join(dir, "pom.xml")) }
selected_node = run_all ? all_node : selected.select { |dir| File.exist?(File.join(dir, "package.json")) }

def generated_blueprint_runtime(generated_blueprints_dir, service)
  cfg = YAML.load_file("#{generated_blueprints_dir}/#{service}.yaml") || {}
  svc = Array(cfg["services"]).first || {}
  svc["runtime"]
end

selected_docker = selected.select do |dir|
  File.exist?(File.join(dir, "Dockerfile")) && %w[image docker].include?(generated_blueprint_runtime(generated_blueprints_dir, dir))
end
selected_static = selected.select { |dir| generated_blueprint_runtime(generated_blueprints_dir, dir) == "static" }

outputs = {
  "maven_services" => JSON.generate(selected_maven),
  "has_maven" => (!selected_maven.empty?).to_s,
  "node_services" => JSON.generate(selected_node),
  "has_node" => (!selected_node.empty?).to_s,
  "docker_services" => JSON.generate(selected_docker),
  "has_docker" => (!selected_docker.empty?).to_s,
  "static_services" => JSON.generate(selected_static),
  "has_static" => (!selected_static.empty?).to_s,
}
File.open(ENV.fetch("GITHUB_OUTPUT"), "a") do |file|
  outputs.each { |key, value| file.puts("#{key}=#{value}") }
end
puts JSON.pretty_generate(outputs.merge("selected_services" => selected))
