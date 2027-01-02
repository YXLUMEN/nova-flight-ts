import {defineConfig} from "vite";
import {injectPlugin} from "./vite-plugin/InjectPlugin.ts";
import {minifyPublicPlugin} from "./vite-plugin/MinifyPublicPlugin.ts";
import InlineEnum from 'unplugin-inline-enum/vite';

const host = process.env.TAURI_DEV_HOST;

const oxcMinify = () => ({
    minify: {
        compress: {
            dropConsole: true,
        }
    }
});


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
        minify: 'oxc',
        rolldownOptions: {
            output: oxcMinify(),
        },
        modulePreload: {polyfill: false},
        reportCompressedSize: false,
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
        InlineEnum(),
        minifyPublicPlugin(),
    ],
    worker: {
        format: 'es',
        rolldownOptions: {
            output: oxcMinify(),
        },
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