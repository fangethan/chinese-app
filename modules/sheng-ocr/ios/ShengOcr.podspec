Pod::Spec.new do |s|
  s.name           = 'ShengOcr'
  s.version        = '1.0.0'
  s.summary        = 'On-device Chinese text recognition (Apple Vision) for Sheng'
  s.description    = 'Reads Simplified and Traditional Chinese (and English) from a photo, on the device.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Sheng'
  s.homepage       = 'https://github.com/fangethan/chinese-app'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
end
