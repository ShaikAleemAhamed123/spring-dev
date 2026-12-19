#!/usr/bin/env ruby
# frozen_string_literal: true

require "json"

# Runs k6 suites against resolved perf URLs and builds the combined report.
services = JSON.parse(ENV.fetch("SERVICES_JSON"))
urls = JSON.parse(ENV.fetch("SERVICE_URLS_JSON"))
profile = ENV.fetch("PROFILE")
token = ENV["PERF_BEARER_TOKEN"].to_s.strip

failed_services = []
services.each do |svc|
  base_url = urls[svc].to_s
  cmd = [{ "PERF_BEARER_TOKEN" => token }, "./perf-tests/run.sh", svc, profile, "perf"]
  cmd[0]["BASE_URL"] = base_url unless base_url.empty?
  cmd[0].delete("PERF_BEARER_TOKEN") if token.empty?
  puts "Running: ./perf-tests/run.sh #{svc} #{profile} perf#{base_url.empty? ? "" : " (BASE_URL=#{base_url})"}"
  failed_services << svc unless system(*cmd)
end

summary_args = [
  "python3", "perf-tests/common/perf_helper.py", "summarize",
  "--reports-dir", "perf-tests/reports",
  "--title", "Perf Render (#{profile})",
  "--html", "perf-tests/reports/index.html",
  "--only", services.join(","),
  "--gh-annotations",
]
step_summary = ENV["GITHUB_STEP_SUMMARY"].to_s.strip
summary_args.push("--markdown", step_summary) unless step_summary.empty?
system(*summary_args) || warn("Warning: failed to generate perf summary")

abort("Perf suite failed for: #{failed_services.join(", ")}") unless failed_services.empty?
