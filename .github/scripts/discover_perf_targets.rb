#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"

# Resolves selected perf services and exposes matrices/booleans to perf-test.yml.
target = ENV["TARGET_SERVICE"].to_s.strip
available = Dir.glob("perf-tests/services/*.js").map { |path| File.basename(path, ".js") }.sort
abort("No perf scripts found under perf-tests/services") if available.empty?

selected = (target.empty? || target == "all") ? available : [target]
missing = selected.reject { |service| available.include?(service) }
abort("Perf script not found for: #{missing.join(", ")}") unless missing.empty?

maven_mods = selected.select { |service| File.exist?(File.join(service, "pom.xml")) }
ui_mods = selected.select { |service| File.exist?(File.join(service, "package.json")) }
outputs = {
  "services" => JSON.generate(selected),
  "maven_modules" => maven_mods.join(","),
  "has_maven" => (!maven_mods.empty?).to_s,
  "has_ui" => (!ui_mods.empty?).to_s,
  "ui_services" => JSON.generate(ui_mods),
}
File.open(ENV.fetch("GITHUB_OUTPUT"), "a") do |file|
  outputs.each { |key, value| file.puts("#{key}=#{value}") }
end
puts JSON.pretty_generate(outputs)
