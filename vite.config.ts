import {defineConfig} from "vite";
import {injectPlugin} from "./vite-plugin/InjectPlugin.ts";
import InlineEnum from 'unplugin-inline-enum/vite';

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
    clearScreen: false,
    server: {
        port: 5173,
        strictPort: true,
        host: host || false,
        hmr: host
            ? {
                protocol: 'ws',
                host,
                port: 5173,
            }
            : undefined,
        watch: {
            ignored: ['**/src-tauri/**'],
        }
    },
    build: {
        outDir: 'dist',
        minify: 'terser',
        terserOptions: {
            ecma: 2025,
            sourceMap: false,
            compress: {
                ecma: 2025,
                builtins_ecma: 2025,
                builtins_pure: true,
                drop_console: true,
                drop_debugger: true,
                passes: 2,
            },
        },
        sourcemap: false,
    },
    define: {},
    plugins: [
        injectPlugin({
            defines: {
                __IS_SERVER__: false,
                __TEST_MULTIPLAYER__: false,
            }
        }),
        InlineEnum()
    ],
    worker: {
        format: 'es',
        plugins: () => [
            injectPlugin({
                defines: {
                    __IS_SERVER__: true
                }
            }),
            InlineEnum()
        ]
    }
});