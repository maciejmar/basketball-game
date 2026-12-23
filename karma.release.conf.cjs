const { createRequire } = require('node:module');
const requireFromWorkspace = createRequire(__filename);

module.exports = (config) => {
  config.set({
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      'karma-jasmine',
      'karma-chrome-launcher',
      'karma-jasmine-html-reporter',
      'karma-coverage',
      '@angular-devkit/build-angular/plugins/karma',
    ].map(requireFromWorkspace),
    reporters: ['progress', 'kjhtml'],
    browsers: ['ChromeHeadless'],
    client: { clearContext: true, jasmine: { random: false } },
    restartOnFileChange: false,
  });
};
