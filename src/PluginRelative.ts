import type {
  PluginParseParams,
  Plugin,
} from './reference.ts'
import { queryAll } from './common.ts'

export default {
  async onParse({
    frag,
    def: {path},
  }: PluginParseParams) {
    const toAbsolute = (_: string, keyword: string, quote: string, innerPath: string) =>
      keyword + quote + new URL(innerPath, path) + quote

    // Matches `@import` in styles too.
    for (const el of queryAll(frag, 'script,style')) {
      el.textContent = el.textContent!.replace(
        /(import|from)\s*("|')(\.{0,2}\/.*?[^\\])\2/g,
        toAbsolute,
      )
    }
  },
} as Plugin
