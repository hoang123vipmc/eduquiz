<?php

namespace App\Http\Controllers;

use App\Services\ImageStorageService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class UploadController extends Controller
{
    // ── Danh sách MIME type thực sự được phép (kiểm tra bằng magic bytes, không tin Content-Type từ client) ──
    private const ALLOWED_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
    ];

    public function uploadImage(Request $request)
    {
        $request->validate([
            'image' => 'required|file|max:5120', // 5MB limit
        ], [
            'image.required' => 'Vui lòng chọn file ảnh để tải lên.',
            'image.file' => 'Dữ liệu ảnh tải lên không hợp lệ.',
            'image.max' => 'Ảnh tải lên vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.',
        ]);

        $file = $request->file('image');

        // ── Security: Kiểm tra MIME thực bằng magic bytes, không tin client Content-Type ──
        $realMime = mime_content_type($file->getRealPath());
        if (!in_array($realMime, self::ALLOWED_MIMES)) {
            return response()->json([
                'success' => false,
                'message' => 'File không hợp lệ. Chỉ chấp nhận ảnh JPEG, PNG, WebP hoặc GIF.'
            ], 422);
        }

        // ── Security: Xây dựng tên file an toàn từ entropy ngẫu nhiên - KHÔNG dùng tên gốc từ client ──
        $mimeToExt = [
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
            'image/gif'  => 'gif',
        ];
        $extension = $mimeToExt[$realMime] ?? 'jpg';
        $filename = 'img_' . Str::random(24) . '_' . time() . '.' . $extension;

        $binary = file_get_contents($file->getRealPath());
        if ($binary === false) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể đọc dữ liệu ảnh tải lên.'
            ], 500);
        }

        $stored = ImageStorageService::store($binary, $filename, $request);

        return response()->json([
            'success' => true,
            'message' => 'Tải ảnh lên thành công.',
            'url'     => $stored['url'],
            'path'    => $stored['path'],
            'storage' => $stored['storage'],
            'data'    => [
                'url'     => $stored['url'],
                'path'    => $stored['path'],
                'storage' => $stored['storage'],
            ],
        ]);
    }
}
