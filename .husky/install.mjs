// Hooks are for local development; production and CI installs may omit dev dependencies.
if (!process.env.CI && process.env.NODE_ENV !== 'production' && process.env.HUSKY !== '0') {
  const { default: husky } = await import('husky');
  const error = husky();
  if (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
