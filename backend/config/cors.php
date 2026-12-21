<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Restrict API access to known frontend origins only.
    | Set FRONTEND_URL in your environment (e.g. Render Environment Variables).
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_unique(array_filter([
        env('APP_ENV', 'production') !== 'production' ? 'http://localhost:3000' : null,
        env('APP_ENV', 'production') !== 'production' ? 'http://127.0.0.1:3000' : null,
        'https://openquiz-free.vercel.app',
        env('FRONTEND_URL') ? rtrim((string) env('FRONTEND_URL'), '/') : null,
    ]))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],

    'exposed_headers' => [],

    'max_age' => 3600,

    'supports_credentials' => false,

];
