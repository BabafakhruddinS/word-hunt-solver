const SIZE = 4;
const TILE_COUNT = SIZE * SIZE;
const MIN_LENGTH = 3;
const MAX_ATTEMPTS = 500;
const GENERATION_TIME_MS = 2500;
const SAMPLE_BOARD = 'STARLINEPOTSCARD';
const LETTER_POOL = 'AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ';

function loadDictionary(text) {
  const words = new Set();
  const prefixes = new Map();
  for (const entry of text.split(/[\s,]+/)) {
    if (!/^[a-z]{3,16}$/i.test(entry)) continue;
    const word = entry.toUpperCase();
    if (words.has(word)) continue;
    words.add(word);
    for (let length = 1; length < word.length; length++) {
      const prefix = word.slice(0, length);
      prefixes.set(prefix, (prefixes.get(prefix) || 0) + 1);
    }
  }
  return { words, prefixes, entries: [...words] };
}

const positions = Array.from({ length: TILE_COUNT }, (_, index) => index);
const neighbors = positions.map(index => positions.filter(other =>
  index !== other &&
  Math.abs(Math.floor(index / SIZE) - Math.floor(other / SIZE)) <= 1 &&
  Math.abs(index % SIZE - other % SIZE) <= 1
));

function findWords(board, dictionary) {
  const found = new Map();
  const foundWithPrefix = new Map();
  const path = [];
  const used = Array(TILE_COUNT).fill(false);

  function visit(index, prefix) {
    const word = prefix + board[index];
    const isNewWord = dictionary.words.has(word) && !found.has(word);
    const canContinue = (dictionary.prefixes.get(word) || 0) > (foundWithPrefix.get(word) || 0);
    if (!canContinue && !isNewWord) return;

    path.push(index);
    used[index] = true;
    if (isNewWord) {
      found.set(word, [...path]);
      for (let length = 1; length < word.length; length++) {
        const prefix = word.slice(0, length);
        foundWithPrefix.set(prefix, (foundWithPrefix.get(prefix) || 0) + 1);
      }
    }
    if (canContinue) {
      for (const next of neighbors[index]) {
        if (!used[next]) visit(next, word);
      }
    }
    used[index] = false;
    path.pop();
  }

  for (const index of positions) visit(index, '');
  return found;
}

function score(length) {
  return [1, 1, 2, 3, 5, 11][Math.min(length, 8) - MIN_LENGTH];
}

function wordCount(count) {
  return `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'}`;
}

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

function randomBoard(dictionary) {
  const board = positions.map(() => LETTER_POOL[randomIndex(LETTER_POOL.length)]);
  const word = dictionary.entries[randomIndex(dictionary.entries.length)];
  const flipRows = randomIndex(2);
  const flipColumns = randomIndex(2);
  const transpose = randomIndex(2);
  const start = randomIndex(TILE_COUNT - word.length + 1);

  // Seed one accepted word along a random section of a path across the board.
  for (let i = 0; i < word.length; i++) {
    const row = Math.floor((start + i) / SIZE);
    const column = (start + i) % SIZE;
    const y = flipRows ? SIZE - 1 - row : row;
    const x = (row % 2) !== flipColumns ? SIZE - 1 - column : column;
    board[transpose ? x * SIZE + y : y * SIZE + x] = word[i];
  }
  return board;
}

const byId = id => document.getElementById(id);
const boardElement = byId('board');
const boardStatus = byId('board-status');
const listStatus = byId('dictionary-status');
const minimum = byId('minimum-words');
const generateButton = byId('generate-board');
const clearButton = byId('clear-board');
const solveButton = byId('solve-board');
const loadButton = byId('load-list');
const restoreButton = byId('restore-list');
const fileInput = byId('word-file');
const listName = byId('dictionary-name');
const resultList = byId('result-list');
const resultsBody = byId('results');
const emptyResults = byId('results-empty');
const englishDictionary = loadDictionary(DEFAULT_WORDS);
let dictionary = englishDictionary;
let selectedWord;

const tiles = positions.map(index => {
  const tile = document.createElement('div');
  tile.className = 'tile';
  const input = document.createElement('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.autocapitalize = 'characters';
  input.spellcheck = false;
  input.setAttribute('aria-label', `Row ${Math.floor(index / SIZE) + 1}, column ${index % SIZE + 1}`);
  tile.append(input);
  boardElement.append(tile);
  return input;
});

function message(element, text = '', error = false) {
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('error', error);
}

function setBoard(letters) {
  tiles.forEach((tile, index) => { tile.value = letters[index] || ''; });
}

function readBoard() {
  return tiles.map(tile => tile.value);
}

function selectPath(button, path = []) {
  if (selectedWord) {
    selectedWord.setAttribute('aria-pressed', 'false');
    selectedWord.closest('tr').classList.remove('selected');
  }
  tiles.forEach(tile => delete tile.parentElement.dataset.step);
  selectedWord = button;
  if (!button) return;

  button.setAttribute('aria-pressed', 'true');
  button.closest('tr').classList.add('selected');
  path.forEach((index, step) => { tiles[index].parentElement.dataset.step = step + 1; });
}

function renderResults(found) {
  const words = [...(found || [])];
  words.sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]));
  selectPath();
  resultsBody.replaceChildren();
  resultList.scrollTop = 0;
  resultList.hidden = words.length === 0;
  emptyResults.hidden = words.length > 0;
  emptyResults.textContent = found ? 'No words found on this board.' : 'Solve or generate a board to see its words.';

  let total = 0;
  const rows = document.createDocumentFragment();
  for (const [word, path] of words) {
    const points = score(word.length);
    total += points;
    const row = document.createElement('tr');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word-button';
    button.textContent = word;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      if (button === selectedWord) selectPath();
      else selectPath(button, path);
    });
    row.insertCell().append(button);
    row.insertCell().textContent = word.length;
    row.insertCell().textContent = points;
    rows.append(row);
  }
  resultsBody.append(rows);
  byId('word-count').textContent = words.length.toLocaleString();
  byId('point-count').textContent = total.toLocaleString();
}

function resetResults() {
  renderResults();
  message(boardStatus);
}

function solve() {
  const board = readBoard();
  const missing = board.findIndex(letter => !/^[A-Z]$/.test(letter));
  if (missing !== -1) {
    message(boardStatus, 'Fill all 16 tiles with letters A–Z before solving.', true);
    tiles[missing].focus();
    return;
  }
  const found = findWords(board, dictionary);
  renderResults(found);
  message(boardStatus, `Board solved. ${wordCount(found.size)} found.`);
}

tiles.forEach((tile, index) => {
  tile.addEventListener('focus', () => tile.select());
  tile.addEventListener('input', event => {
    const typed = (event.data ?? tile.value).toUpperCase();
    tile.value = typed.match(/[A-Z]/)?.[0] || '';
    resetResults();
    if (typed && !tile.value) message(boardStatus, 'Use letters A–Z in the board.', true);
    if (tile.value) tiles[index + 1]?.focus();
  });
  tile.addEventListener('paste', event => {
    event.preventDefault();
    const letters = event.clipboardData.getData('text').replace(/\s/g, '').toUpperCase();
    if (/^[A-Z]{16}$/.test(letters)) {
      setBoard(letters);
      resetResults();
    } else if (/^[A-Z]$/.test(letters)) {
      tile.value = letters;
      resetResults();
      tiles[index + 1]?.focus();
    } else {
      message(boardStatus, 'Paste one letter or exactly 16 letters A–Z.', true);
    }
  });
  tile.addEventListener('keydown', event => {
    const moves = {
      ArrowLeft: index % SIZE > 0 ? index - 1 : index,
      ArrowRight: index % SIZE < SIZE - 1 ? index + 1 : index,
      ArrowUp: index >= SIZE ? index - SIZE : index,
      ArrowDown: index < TILE_COUNT - SIZE ? index + SIZE : index,
    };
    if (event.key in moves) {
      event.preventDefault();
      tiles[moves[event.key]].focus();
    } else if (event.key === 'Backspace' && !tile.value) {
      event.preventDefault();
      tiles[index - 1]?.focus();
    } else if (event.key === 'Enter') {
      solve();
    }
  });
});

clearButton.addEventListener('click', () => {
  setBoard('');
  resetResults();
  tiles[0].focus();
});
solveButton.addEventListener('click', solve);

function setBusy(busy) {
  for (const control of [...tiles, clearButton, solveButton, generateButton, minimum, loadButton, restoreButton]) {
    control.disabled = busy;
  }
}

byId('generate-form').addEventListener('submit', async event => {
  event.preventDefault();
  const target = minimum.valueAsNumber;
  if (!Number.isSafeInteger(target) || target < 1 || target > dictionary.words.size) {
    message(boardStatus, `Enter a whole number from 1 to ${dictionary.words.size.toLocaleString()}.`, true);
    minimum.focus();
    return;
  }

  setBusy(true);
  message(boardStatus, 'Looking for a board…');
  const deadline = performance.now() + GENERATION_TIME_MS;
  let attempts = 0;
  try {
    do {
      attempts++;
      const board = randomBoard(dictionary);
      const found = findWords(board, dictionary);
      if (found.size >= target) {
        setBoard(board);
        renderResults(found);
        message(boardStatus, `Generated a board with ${wordCount(found.size)}.`);
        return;
      }
      if (attempts % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    } while (attempts < MAX_ATTEMPTS && performance.now() < deadline);
    message(boardStatus, `No board reached ${wordCount(target)} within the search limit. Try a lower minimum.`, true);
  } finally {
    setBusy(false);
  }
});

function useDictionary(nextDictionary, name) {
  dictionary = nextDictionary;
  listName.textContent = name;
  listName.title = name;
  restoreButton.hidden = dictionary === englishDictionary;
  const board = readBoard();
  resetResults();
  if (board.every(Boolean)) renderResults(findWords(board, dictionary));
}

loadButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  setBusy(true);
  try {
    const nextDictionary = loadDictionary(await file.text());
    if (!nextDictionary.words.size) {
      message(listStatus, 'Use a text file with words of 3–16 letters, separated by spaces, new lines, or commas.', true);
      return;
    }
    useDictionary(nextDictionary, file.name);
    message(listStatus, `Loaded ${wordCount(dictionary.words.size)} from ${file.name}.`);
  } catch {
    message(listStatus, 'The word list could not be read. Choose another text file.', true);
  } finally {
    fileInput.value = '';
    setBusy(false);
  }
});
restoreButton.addEventListener('click', () => {
  useDictionary(englishDictionary, 'English word list');
  message(listStatus, 'Using the built-in English word list.');
});

setBoard(SAMPLE_BOARD);
renderResults(findWords(readBoard(), dictionary));
resultsBody.querySelector('button')?.click();
