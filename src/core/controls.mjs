// Functional groupings follow the supplied CX II CAS research photo.
// Case, pad, keycaps and spacing use original Study CAS geometry.
export const controls = [
  ['navigation', [
    ['esc', 'esc', 'escape'], ['scratch', '▤', 'scratch', 'save', 'save'], ['tab', 'tab', 'tab'],
    ['up', '▲', 'history:-1'], ['left', '◀', 'move:-1', undefined, 'previous-page'], ['center', '●', 'enter'],
    ['right', '▶', 'move:1', undefined, 'next-page'], ['down', '▼', 'history:1'],
    ['home', '⌂', 'home-menu'], ['file', 'doc', 'file-menu', '+ page', 'choose-page'], ['menu', 'menu', 'calc-menu'],
  ]],
  ['modifiers', [
    ['ctrl', 'ctrl', 'latch:ctrl'], ['shift', '⇧ shift', 'latch:shift'],
    ['var', 'var', 'variables', 'sto→', 'emit:→'], ['del', 'del', 'delete', 'clear', 'clear-entry'],
  ]],
  ['arithmetic', [
    ['equal', '=', '=', '≠ ≤ ≥', 'inequality-menu'], ['trig', 'trig', 'trig-menu'],
    ['7', '7', '7'], ['8', '8', '8'], ['9', '9', '9'],
    ['templates', 'templates', 'template-menu'], ['catalog', 'book', 'catalog', '∞β°', 'symbol-menu'],
    ['power', '^', 'template:power', 'ⁿ√', 'template:root'], ['square', 'x²', '²', '√', 'template:sqrt'],
    ['4', '4', '4'], ['5', '5', '5'], ['6', '6', '6'],
    ['multiply', '×', '×'], ['divide', '÷', '÷', '□⁄□', 'template:fraction'],
    ['exp', 'eˣ', 'template:exponential' , 'ln', 'command:ln'], ['log', '10ˣ', 'template:ten-power', 'log', 'template:log-base'],
    ['1', '1', '1'], ['2', '2', '2'], ['3', '3', '3'], ['plus', '+', '+'], ['minus', '−', '−'],
    ['left-paren', '(', '(', '[ ]', 'template:matrix'], ['right-paren', ')', ')', '{ }', 'template:list'],
    ['0', '0', '0'], ['point', '.', '.'], ['negative', '(−)', '−', 'ans', 'emit:ans'],
    ['enter', 'enter', 'enter', '≈', 'approximate'],
  ]],
  ['alphabet', [
    ['scientific', 'EE', 'emit:E'], ...'abcdefg'.split('').map(letterKey), ['symbols', '?!', 'symbol-menu'],
    ['pi', 'π▸', 'pi-menu', undefined, 'symbol-menu'], ...'hijklmn'.split('').map(letterKey),
    ['comma', ',', ','], ...'opqrstu'.split('').map(letterKey), ['statement', ':', ':'],
    ['logic', 'and', 'logic-menu'], ...'vwxyz'.split('').map(letterKey), ['space', '⎵', ' '],
  ]],
];

function letterKey(letter) {
  return [letter, letter.toUpperCase(), letter];
}
