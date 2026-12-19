module.exports = {
  extends: ['@commitlint/config-conventional'],
  ignores: [commit => commit.includes('[skip ci]')],
  rules: {
    'scope-enum': [
      2,
      'always',
      [
        '2d',
        'core',
        'create',
        'docs',
        'e2e',
        'examples',
        'ffmpeg',
        'legacy',
        'player',
        'ui',
        'vite-plugin',
        // Fork packages (packages/studio-*).
        'studio-2d',
        'studio-audio',
        'studio-cli',
        'studio-render',
        'studio-schema',
        'studio-template',
        'studio-ui',
      ],
    ],
  },
};
