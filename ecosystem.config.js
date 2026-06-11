module.exports = {
  apps: [
    {
      name: "caolis",
      cwd: "/root/caolis",
      script: "pnpm",
      args: "start",
      env: {
        PORT: 4040,
        NODE_ENV: "production"
      }
    }
  ]
};
