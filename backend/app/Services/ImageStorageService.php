<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ImageStorageService
{
    /**
     * Store an image binary on Cloudinary when configured, falling back to local public/uploads.
     *
     * @return array{url: string, path: string, storage: 'cloudinary'|'local'}
     */
    public static function store(string $binaryContent, string $filename, Request $request): array
    {
        $cloudName = (string) config('services.cloudinary.cloud_name', '');
        $apiKey    = (string) config('services.cloudinary.api_key', '');
        $apiSecret = (string) config('services.cloudinary.api_secret', '');
        $folder    = (string) config('services.cloudinary.folder', 'openquiz');

        if ($cloudName !== '' && $apiKey !== '' && $apiSecret !== '') {
            try {
                $timestamp = (string) time();
                $signString = $folder !== ''
                    ? "folder={$folder}&timestamp={$timestamp}"
                    : "timestamp={$timestamp}";
                $signature = sha1($signString . $apiSecret);

                $payload = [
                    'api_key'   => $apiKey,
                    'timestamp' => $timestamp,
                    'signature' => $signature,
                ];
                if ($folder !== '') {
                    $payload['folder'] = $folder;
                }

                $response = Http::timeout(20)
                    ->attach('file', $binaryContent, $filename)
                    ->post("https://api.cloudinary.com/v1_1/{$cloudName}/image/upload", $payload);

                $secureUrl = $response->json('secure_url');
                if ($response->successful() && is_string($secureUrl) && $secureUrl !== '') {
                    return [
                        'url'     => $secureUrl,
                        'path'    => (string) ($response->json('public_id') ?? $filename),
                        'storage' => 'cloudinary',
                    ];
                }

                Log::warning('Cloudinary image upload failed; falling back to local storage.', [
                    'status' => $response->status(),
                    'body'   => substr((string) $response->body(), 0, 300),
                ]);
            } catch (\Throwable $e) {
                Log::warning('Cloudinary image upload exception; falling back to local storage.', [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // shortcut: local public/uploads is ephemeral on Render Free, configure CLOUDINARY_* env vars for persistent storage
        $destinationPath = public_path('uploads');
        if (!file_exists($destinationPath)) {
            mkdir($destinationPath, 0755, true);
        }

        file_put_contents($destinationPath . '/' . $filename, $binaryContent);

        $baseUrl = rtrim((string) config('app.url'), '/');
        if (str_contains($baseUrl, 'localhost') && $request->getSchemeAndHttpHost()) {
            $baseUrl = $request->getSchemeAndHttpHost();
        }

        return [
            'url'     => $baseUrl . '/uploads/' . $filename,
            'path'    => '/uploads/' . $filename,
            'storage' => 'local',
        ];
    }
}
