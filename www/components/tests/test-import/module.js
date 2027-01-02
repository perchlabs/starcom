// In an imported file `./` is next to that file, as usual.
export {where as nested} from './parts/module.js'
export const where = 'component'
export const image = new URL('./test-image.svg', import.meta.url).href
