<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'google' => [
        'client_id' => trim((string) env('GOOGLE_CLIENT_ID', 'mock-client-id'), " \t\n\r\0\x0B\"'"),
        'client_secret' => trim((string) env('GOOGLE_CLIENT_SECRET', 'mock-client-secret'), " \t\n\r\0\x0B\"'"),
        'redirect' => trim((string) env('GOOGLE_REDIRECT_URI', 'http://localhost:8000/api/v1/auth/callback/google'), " \t\n\r\0\x0B\"'"),
    ],

    'cloudinary' => [
        'cloud_name' => trim((string) env('CLOUDINARY_CLOUD_NAME', ''), " \t\n\r\0\x0B\"'"),
        'api_key'    => trim((string) env('CLOUDINARY_API_KEY', ''), " \t\n\r\0\x0B\"'"),
        'api_secret' => trim((string) env('CLOUDINARY_API_SECRET', ''), " \t\n\r\0\x0B\"'"),
        'folder'     => trim((string) env('CLOUDINARY_FOLDER', 'openquiz'), " \t\n\r\0\x0B\"'"),
    ],

];
