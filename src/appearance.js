export const palettes = {
  light: '#f6f0df',
  dark: '#20211f',
  color: '#eae6fa',
  forest: '#183128',
  gold: '#ffebcc',
  silver: '#dbe5ef',
}
export const looks = Object.keys(palettes)
// Migrate the retired rotating mode to a steady paper palette.
export const getLook = saved => looks.includes(saved) ? saved : 'light'
