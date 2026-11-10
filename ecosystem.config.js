module.exports = {
  apps: [
    {
      name: 'it-management-backend',
      cwd: '/home/bylinelm/itmanagement.bylinelms.com/backend',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'development',
        PORT: 5001,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 5001,
      },
      watch: false,
      max_memory_restart: '300M',
      error_file: './logs/it-management-backend-error.log',
      out_file: './logs/it-management-backend-out.log',
      time: true,
    },
  ],
};
