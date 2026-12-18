<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Tin tưởng proxy ngược (Render) để lấy đúng IP thực của người truy cập
        $middleware->trustProxies(at: '*');

        // Gắn Security Headers và bộ đếm truy cập nhẹ vào toàn bộ API responses
        $middleware->appendToGroup('api', \App\Http\Middleware\SecurityHeadersMiddleware::class);
        $middleware->appendToGroup('api', \App\Http\Middleware\TrackTrafficMiddleware::class);

        $middleware->alias([
            'role' => \App\Http\Middleware\RoleMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );
    })->create();
