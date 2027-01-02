import type {Plugin, ResolvedConfig} from "vite";
import {promises as fs} from "node:fs";
import path from "node:path";
import {transform as transformCss} from "lightningcss";
import {MinifierOptions, minify as minifyHtml} from "html-minifier";

async function* walk(dir: string): AsyncGenerator<string> {
    for (const entry of await fs.readdir(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* walk(full);
        else if (entry.isFile()) yield full;
    }
}

export function minifyPublicPlugin(): Plugin {
    let resolved: ResolvedConfig;

    return {
        name: "nf-minify-public",
        apply: "build",
        configResolved(config) {
            resolved = config;
        },
        async closeBundle() {
            const {root, publicDir, build} = resolved;
            if (!publicDir || build.copyPublicDir === false) return;

            const outDir = path.resolve(root, build.outDir);
            const htmlConfig: MinifierOptions = {
                collapseWhitespace: true,
                // Blank is folded into a space to avoid disrupting the spacing between inline elements
                conservativeCollapse: true,
                removeComments: true,
                // Do not retain any template syntax blocks
                ignoreCustomFragments: [],
                strictCustomFragments: true,
                maxInputLength: 64 * 1024,
                // throw when fail
                continueOnMinifyError: false,
                continueOnParseError: false,
            };

            // Only traverse files that exist in the public directory
            for await (const file of walk(publicDir)) {
                const ext = path.extname(file).toLowerCase();
                if (ext !== ".css" && ext !== ".html" && ext !== ".json") continue;

                const target = path.join(outDir, path.relative(publicDir, file));

                if (ext === ".css") {
                    const {code} = transformCss({
                        filename: file,
                        code: await fs.readFile(file),
                        minify: true,
                    });
                    await fs.writeFile(target, code);
                    continue;
                }

                if (ext === ".html") {
                    const html = await fs.readFile(file, "utf8");
                    await fs.writeFile(target, await minifyHtml(html, htmlConfig));
                    continue;
                }

                const json = await fs.readFile(file, "utf8");
                await fs.writeFile(target, JSON.stringify(JSON.parse(json)));
            }
        },
    };
}