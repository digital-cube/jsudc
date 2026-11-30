// For Jest only (jest-expo's transform); the build is `tsc`.
module.exports = (api) => {
  api.cache(true);
  return { presets: ["babel-preset-expo"] };
};
