module.exports = ({ config }) => {
  const rawBase = (process.env.EXPO_BASE_URL || '').trim();
  const baseUrl = rawBase ? `/${rawBase.replace(/^\/+|\/+$/g, '')}` : '';

  return {
    ...config,
    web: {
      ...config.web,
      output: 'single',
    },
    ...(baseUrl
      ? {
          experiments: {
            ...config.experiments,
            baseUrl,
          },
        }
      : {}),
  };
};
