// Color palettes (F62). Each palette has a light set (Dawn) and a dark set (Night). Both are deep backgrounds with cream text.
// The same values live in src/styles/expedition.css (expedition) and src/styles/expedition-palettes.css (the rest);
// tests/palettes.test.js fails when the two drift apart or a pair drops below its contrast limit. Pure data, no DOM.
//   PALETTES        [{ id, label, themeColor: { light, dark }, swatch, light: {tokens}, dark: {tokens} }]
//                   swatch: { sky, low, ridge, near, sun, mark }, the small picture in the picker. Always the Dawn colors,
//                   because the Night ones are too close to each other to tell apart at that size
//   SIGNAL_COLORS   good, warn and danger: the same in every palette, so a warning never changes meaning
//   paletteById(id) the palette, or expedition when the id is unknown

export const SIGNAL_COLORS = { good: '#B7D8B0', warn: '#F3C08A', danger: '#FFB9A6' };

const swatch = (t) => ({ sky: t['haze-1'], low: t['haze-2'], ridge: t['haze-3'], near: t['haze-4'], sun: t.accent, mark: t['on-accent'] });
const palette = (id, label, light, dark) => ({
  id, label, light, dark,
  themeColor: { light: light['haze-1'], dark: dark['haze-1'] },
  swatch: swatch(light),
});

export const PALETTES = [
  palette('expedition', 'Expedition', {
    'haze-1': '#7A7553', 'haze-2': '#5E563F', 'haze-3': '#3F352A', 'haze-4': '#2A211B',
    panel: '#4A3F31', 'panel-2': '#382F25', field: '#2F2A20', shade: '#5F523E', lav: '#574A3A',
    text: '#FFFCF3', dim: '#E2D9C6', accent: '#F3EAD3', 'on-accent': '#2A211B',
    line: '#9A8B73', hairline: '#6B5D49', 'check-border': '#C9BCA2', 'peach-mid': '#8A7A5E', 'bar-metal': '#B8AB94',
  }, {
    'haze-1': '#2C3331', 'haze-2': '#1C2221', 'haze-3': '#141716', 'haze-4': '#0B0C0D',
    panel: '#262520', 'panel-2': '#1B1A17', field: '#171714', shade: '#37342C', lav: '#2F2D26',
    text: '#FFFCF3', dim: '#D3CBBB', accent: '#F3EAD3', 'on-accent': '#1B1A17',
    line: '#847B6A', hairline: '#48443A', 'check-border': '#A99F8A', 'peach-mid': '#6E6553', 'bar-metal': '#A59A86',
  }),
  palette('sage', 'Sage', {
    'haze-1': '#677963', 'haze-2': '#4A5C4C', 'haze-3': '#2B3B31', 'haze-4': '#18271F',
    panel: '#354639', 'panel-2': '#25352B', field: '#1F2F26', shade: '#48594A', lav: '#405243',
    text: '#FFFCF3', dim: '#D7DDC9', accent: '#E8EEDA', 'on-accent': '#18271F',
    line: '#8A917A', hairline: '#536553', 'check-border': '#BAC1AA', 'peach-mid': '#71826B', 'bar-metal': '#AAB099',
  }, {
    'haze-1': '#29352D', 'haze-2': '#19231E', 'haze-3': '#121815', 'haze-4': '#080D0B',
    panel: '#1D2822', 'panel-2': '#161C19', field: '#131816', shade: '#2C3830', lav: '#253029',
    text: '#FFFCF3', dim: '#C9CFBB', accent: '#E8EEDA', 'on-accent': '#161C19',
    line: '#71826B', hairline: '#3B483E', 'check-border': '#9DA38D', 'peach-mid': '#5A6C59', 'bar-metal': '#989F88',
  }),
  palette('ocean', 'Ocean', {
    'haze-1': '#537B86', 'haze-2': '#3B5C69', 'haze-3': '#223A48', 'haze-4': '#122533',
    panel: '#2A4553', 'panel-2': '#1D3442', field: '#182D3B', shade: '#395966', lav: '#33515F',
    text: '#FFFCF3', dim: '#C9DEE4', accent: '#DAEFF4', 'on-accent': '#122533',
    line: '#7A9298', hairline: '#436572', 'check-border': '#AAC3C9', 'peach-mid': '#5B848E', 'bar-metal': '#99B2B8',
  }, {
    'haze-1': '#23343E', 'haze-2': '#15222C', 'haze-3': '#10171D', 'haze-4': '#070D12',
    panel: '#182731', 'panel-2': '#141B21', field: '#11181D', shade: '#263741', lav: '#1F2F3A',
    text: '#FFFCF3', dim: '#BCD0D5', accent: '#DAEFF4', 'on-accent': '#141B21',
    line: '#5B848E', hairline: '#334852', 'check-border': '#8DA5AB', 'peach-mid': '#486C78', 'bar-metal': '#88A0A7',
  }),
  palette('lavender', 'Lavender', {
    'haze-1': '#786E8A', 'haze-2': '#5A516A', 'haze-3': '#3B3247', 'haze-4': '#271F31',
    panel: '#453C52', 'panel-2': '#352C40', field: '#2E2639', shade: '#584F67', lav: '#50475F',
    text: '#FFFCF3', dim: '#DED6E8', accent: '#EEE7F9', 'on-accent': '#271F31',
    line: '#91899D', hairline: '#635A74', 'check-border': '#C2B9CE', 'peach-mid': '#807793', 'bar-metal': '#B1A8BD',
  }, {
    'haze-1': '#342E3D', 'haze-2': '#231D2B', 'haze-3': '#18151C', 'haze-4': '#0D0A11',
    panel: '#282230', 'panel-2': '#1C1820', field: '#18151D', shade: '#373140', lav: '#302A38',
    text: '#FFFCF3', dim: '#CFC8D9', accent: '#EEE7F9', 'on-accent': '#1C1820',
    line: '#807793', hairline: '#474152', 'check-border': '#A49CB0', 'peach-mid': '#6A617B', 'bar-metal': '#A097AB',
  }),
  palette('mono', 'Mono', {
    'haze-1': '#737373', 'haze-2': '#565656', 'haze-3': '#373737', 'haze-4': '#232323',
    panel: '#414141', 'panel-2': '#313131', field: '#2B2B2B', shade: '#545454', lav: '#4C4C4C',
    text: '#FAFAFA', dim: '#DADADA', accent: '#EAEAEA', 'on-accent': '#232323',
    line: '#8D8D8D', hairline: '#5F5F5F', 'check-border': '#BDBDBD', 'peach-mid': '#7C7C7C', 'bar-metal': '#ACACAC',
  }, {
    'haze-1': '#313131', 'haze-2': '#202020', 'haze-3': '#161616', 'haze-4': '#0C0C0C',
    panel: '#252525', 'panel-2': '#1A1A1A', field: '#171717', shade: '#343434', lav: '#2D2D2D',
    text: '#FAFAFA', dim: '#CCCCCC', accent: '#EAEAEA', 'on-accent': '#1A1A1A',
    line: '#7C7C7C', hairline: '#444444', 'check-border': '#A0A0A0', 'peach-mid': '#666666', 'bar-metal': '#9B9B9B',
  }),
];

export const paletteById = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];
