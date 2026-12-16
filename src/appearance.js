export const palettes = {
  light: '#f6f0df',
  dark: '#20211f',
  color: '#eae6fa',
  forest: '#183128',
  gold: '#ffebcc',
  silver: '#dbe5ef',
}
export const looks = [...Object.keys(palettes), 'cycle']
const rotating = ['light','forest','gold','color','dark']
export const getLook = saved => looks.includes(saved) ? saved : 'light'
export const activePalette = (look, count = 0, reveal = false) =>
  look === 'cycle' ? (reveal ? 'silver' : rotating[count % rotating.length]) : getLook(look)
