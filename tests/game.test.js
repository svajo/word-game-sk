// Run with: node tests/game.test.js (no dependencies required).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const readJson = name => JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8'));

async function createGame(failures = {}, storage = new Map(), storageBlocked = false) {
    const elements = new Map();
    const makeElement = () => {
        const classes = new Set();
        const listeners = {};
        const attributes = new Map();
        return {
            children: [], style: { setProperty() {} }, textContent: '', hidden: false,
            set innerHTML(_) { this.children = []; },
            classList: {
                add: name => classes.add(name), remove: name => classes.delete(name),
                contains: name => classes.has(name),
                toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name)
            },
            setAttribute(name, value) { attributes.set(name, value); },
            getAttribute(name) { return attributes.get(name) ?? null; },
            scrollIntoView() {}, appendChild(child) { this.children.push(child); },
            addEventListener(name, fn) { listeners[name] = fn; },
            fire(name) { if (listeners[name]) listeners[name](); }
        };
    };
    const element = id => {
        if (!elements.has(id)) elements.set(id, makeElement());
        return elements.get(id);
    };
    const timerOptions = {
        '.difficulty-button[data-level]': [['difficulty-one', 'data-level', '1'], ['difficulty-five', 'data-level', '5']],
        '.duration-button[data-time]': [['preset-five-minutes', 'data-time', '300']],
        '.minute-option': [['minute-twenty', 'data-value', '20']],
        '.second-option': [['second-fifteen', 'data-value', '15']]
    };
    for (const options of Object.values(timerOptions)) {
        for (const [id, name, value] of options) element(id).setAttribute(name, value);
    }
    let now = 1000;
    let tick;
    const modal = {
        visible: false, opening: false,
        show() { this.visible = true; this.opening = true; },
        hide() { if (!this.opening) this.visible = false; }
    };
    const context = vm.createContext({
        console: { warn() {}, error() {} },
        Date: class FakeDate extends Date {
            constructor(...args) { super(...(args.length ? args : [now])); }
            static now() { return now; }
        },
        Math: Object.assign(Object.create(Math), { random: () => 0 }),
        fetch: async url => {
            const failure = failures[url];
            if (failure === 'network') throw new Error('Network error');
            return {
                ok: failure !== 'http', status: failure === 'http' ? 404 : 200,
                json: async () => {
                    if (failure === 'json') throw new SyntaxError('Invalid JSON');
                    return readJson(path.basename(url));
                }
            };
        },
        document: {
            getElementById: element, createElement: makeElement,
            querySelectorAll: selector => (timerOptions[selector] || []).map(([id]) => element(id)),
            body: makeElement(), documentElement: makeElement()
        },
        window: { addEventListener() {}, scrollTo() {}, innerHeight: 375, scrollY: 0,
            localStorage: {
                getItem(key) { if (storageBlocked) throw new Error('Blocked'); return storage.get(key) || null; },
                setItem(key, value) { if (storageBlocked) throw new Error('Blocked'); storage.set(key, value); }
            },
            sessionStorage: {
                getItem(key) { if (storageBlocked) throw new Error('Blocked'); return storage.get(key) || null; },
                setItem(key, value) { if (storageBlocked) throw new Error('Blocked'); storage.set(key, value); }
            }
        },
        screen: {}, bootstrap: { Modal: { getOrCreateInstance: () => modal } },
        requestAnimationFrame: fn => fn(),
        setInterval: fn => { tick = fn; return 1; }, clearInterval: () => { tick = null; }
    });
    vm.runInContext(source, context);
    await new Promise(resolve => setImmediate(resolve));
    return {
        element, modal, eval: code => vm.runInContext(code, context),
        advance: ms => { now += ms; }, tick: () => tick && tick(),
        start: (deck = ['Franz Kafka', 'pes', 'mačka']) => {
            vm.runInContext(`words = ${JSON.stringify(deck)}; startGame(30);`, context);
        }
    };
}

(async () => {
    const descriptions = readJson('word_descriptions.json');
    const words = new Set(Object.values(readJson('words.json')).filter(Array.isArray).flat());
    for (const [category, entries] of Object.entries(readJson('words.json'))) {
        if (!Array.isArray(entries)) continue;
        const keys = entries.map(word => word.normalize('NFC').trim().toLocaleLowerCase('sk-SK'));
        assert.strictEqual(new Set(keys).size, entries.length, `Duplicate words in ${category}`);
        assert(entries.every(word => word === word.trim() && word === word.normalize('NFC')));
    }
    const difficulties = readJson('word_difficulty.json');
    const levels = new Set(['ľahké', 'stredné', 'náročné']);
    for (const word of words) {
        assert(Object.hasOwn(descriptions, word), 'Missing description: ' + word);
        assert(levels.has(difficulties[word]), 'Missing or invalid difficulty: ' + word);
    }
    for (const word of Object.keys(difficulties)) {
        assert(words.has(word), 'Difficulty has no matching word: ' + word);
    }
    for (const word of Object.keys(readJson('words_metadata.json'))) {
        assert(words.has(word), `Metadata has no matching word: ${word}`);
    }
    for (const [word, entry] of Object.entries(descriptions)) {
        assert(words.has(word), `Description has no matching word: ${word}`);
        assert(typeof entry.description === 'string' && entry.description.trim());
        assert(entry.description.length <= 160, `Description too long: ${word}`);
        assert(new URL(entry.source).protocol === 'https:');
    }

    const timer = await createGame();
    const custom = timer.element('custom-duration');
    const preset = timer.element('preset-five-minutes');
    const customControls = timer.element('custom-timer');
    const start = timer.element('start-selected-game');
    timer.eval("selectCategory('Zvieratá')");
    timer.element('continue-to-difficulty').fire('click');
    assert.strictEqual(timer.element('round-difficulty').style.display, 'block');
    timer.element('difficulty-five').fire('click');
    assert.strictEqual(timer.element('round-duration').style.display, 'block');
    timer.element('back-to-difficulty').fire('click');
    assert.strictEqual(timer.element('round-difficulty').style.display, 'block');
    timer.element('difficulty-back-to-guesser').fire('click');
    assert.strictEqual(timer.element('guesser-selection').style.display, 'block');
    timer.element('continue-to-difficulty').fire('click');
    timer.element('difficulty-one').fire('click');
    assert.strictEqual(timer.element('selected-difficulty-summary').textContent, 'Náročnosť: úroveň 1');
    assert(customControls.hidden);
    custom.fire('click');
    assert(custom.classList.contains('selected'));
    assert.strictEqual(custom.getAttribute('aria-expanded'), 'true');
    assert(!customControls.hidden && start.disabled);
    timer.element('minute-twenty').fire('click');
    timer.element('second-fifteen').fire('click');
    assert(!start.disabled);
    preset.fire('click');
    assert(preset.classList.contains('selected') && !custom.classList.contains('selected'));
    assert(customControls.hidden);
    assert.strictEqual(timer.eval('selectedDuration'), 300);
    custom.fire('click');
    assert(custom.classList.contains('selected') && !preset.classList.contains('selected'));
    assert.strictEqual(custom.getAttribute('aria-pressed'), 'true');
    assert.strictEqual(preset.getAttribute('aria-pressed'), 'false');
    start.fire('click');
    assert.strictEqual(timer.eval('remainingTime'), 1215);
    assert.strictEqual(difficulties[timer.element('word-display').textContent], 'ľahké');
    const firstCard = timer.element('word-display').textContent;
    timer.advance(1215000);
    timer.tick();
    timer.element('replay-button').fire('click');
    assert.strictEqual(timer.eval('selectedDifficulty'), 1);
    assert.strictEqual(difficulties[timer.element('word-display').textContent], 'ľahké');
    assert.notStrictEqual(timer.element('word-display').textContent, firstCard);

    const storedResultsKey = 'hadaj-slova-results-v1';
    const oldResult = { id: 'legacy', guesser: 'Eva', category: 'Zvieratá', duration: 30, correct: 12 };
    const hardResult = { ...oldResult, id: 'hard', difficulty: 5 };
    const sameLevel = { ...oldResult, id: 'easy', difficulty: 1, correct: 7 };
    const historyStorage = new Map([[storedResultsKey, JSON.stringify([oldResult, hardResult, sameLevel])]]);
    const history = await createGame({}, historyStorage);
    history.eval("currentCategory = 'Zvieratá'; currentGuesser = 'Eva'; selectedDifficulty = 1;");
    history.start(['pes']);
    history.element('correct-button').fire('click');
    const saved = JSON.parse(historyStorage.get(storedResultsKey));
    assert.strictEqual(saved[0].difficulty, 1);
    assert.deepStrictEqual(saved.slice(1), [oldResult, hardResult, sameLevel]);

    const rank = history.element('result-rankings').children[1].children[1].children[0];
    assert.deepStrictEqual(rank.children.slice(3).map(cell => cell.textContent), ['Úroveň 1', '2.', '2']);

    const difficultyFilter = history.element('filter-difficulty');
    const historyRows = history.element('history-rows');
    history.element('history-modal').fire('show.bs.modal');
    assert.deepStrictEqual(difficultyFilter.children.map(option => option.textContent), ['Bez úrovne', 'Úroveň 1', 'Úroveň 5']);
    difficultyFilter.value = '0';
    difficultyFilter.fire('change');
    assert.strictEqual(historyRows.children[0].children[4].textContent, 'Bez úrovne');
    assert.strictEqual(historyRows.children[1].children[0].colSpan, 9);
    difficultyFilter.value = '5';
    difficultyFilter.fire('change');
    assert.strictEqual(historyRows.children[0].children[4].textContent, 'Úroveň 5');
    assert.strictEqual(historyRows.children[1].children[0].colSpan, 9);
    difficultyFilter.value = '1';
    history.element('filter-category').value = 'Zvieratá';
    difficultyFilter.fire('change');
    assert.deepStrictEqual(historyRows.children.slice(0, 2).map(row => row.children[4].textContent), ['Úroveň 1', 'Úroveň 1']);

    const ratios = await createGame();
    const ratedCards = {};
    for (const kind of levels) {
        for (let i = 0; i < 12; i++) ratedCards[kind + i] = kind;
    }
    ratios.eval('wordDifficulty = ' + JSON.stringify(ratedCards));
    for (const [index, counts] of [[4, 0, 0], [2, 2, 0], [1, 2, 1], [0, 2, 2], [0, 0, 4]].entries()) {
        const deck = ratios.eval('orderWordsByDifficulty(Object.keys(wordDifficulty), difficultyPatterns[' + index + '])');
        assert.strictEqual(new Set(deck).size, Object.keys(ratedCards).length);
        for (let offset = 0; offset < 12; offset += 4) {
            const block = deck.slice(offset, offset + 4);
            assert.deepStrictEqual([...levels].map(kind => block.filter(word => ratedCards[word] === kind).length), counts);
        }
    }
    const fallback = ratios.eval("orderWordsByDifficulty(['stredné0', 'ľahké0', 'náročné0', 'ľahké1'], difficultyPatterns[4])");
    assert.deepStrictEqual(Array.from(fallback, word => ratedCards[word]), ['náročné', 'ľahké', 'ľahké', 'stredné']);

    const game = await createGame();
    assert(game.element('categories').children.length > 0);
    game.start(['Franz Kafka', 'testovacie heslo bez popisu', 'mačka']);
    assert.strictEqual(game.element('word-description').textContent, descriptions['Franz Kafka'].description);
    assert.strictEqual(game.element('word-description').hidden, false);
    game.element('correct-button').fire('click');
    assert.strictEqual(game.eval('correctGuesses'), 1);
    assert.strictEqual(game.element('word-description').textContent, '');
    assert.strictEqual(game.element('word-description').hidden, true);
    game.element('incorrect-button').fire('click');
    game.element('skip-button').fire('click');
    assert.strictEqual(game.eval('totalGuesses'), 3);
    assert.strictEqual(game.eval('incorrectGuesses'), 1);
    assert.strictEqual(game.eval('skippedGuesses'), 1);
    const recapRows = game.element('round-recap-rows').children;
    assert.deepStrictEqual(recapRows.map(row => row.children[1].textContent),
        [difficulties['Franz Kafka'], 'stredné', difficulties['mačka']]);
    assert.deepStrictEqual(recapRows.map(row => row.children[2].textContent),
        ['Správne', 'Nesprávne', 'Preskočené']);
    assert.strictEqual(game.eval('roundActive'), false);
    game.element('correct-button').fire('click');
    assert.strictEqual(game.eval('totalGuesses'), 3);

    for (const button of ['correct-button', 'incorrect-button', 'skip-button']) {
        const expired = await createGame();
        expired.start();
        expired.advance(30000); // Deadline reached, but the timer callback has not run.
        expired.element(button).fire('click');
        assert.strictEqual(expired.eval('totalGuesses'), 0, `${button} accepted a late answer`);
        assert.strictEqual(expired.eval('roundActive'), false);
    }

    for (const duringTransition of [false, true]) {
        const ending = await createGame();
        ending.start();
        ending.element('cancel-button').fire('click');
        if (!duringTransition) ending.modal.opening = false;
        ending.advance(30000);
        ending.tick();
        ending.modal.opening = false;
        ending.element('confirmation-modal').fire('shown.bs.modal');
        assert.strictEqual(ending.modal.visible, false, 'Dialog covered the results');
        assert.strictEqual(ending.element('end-screen').style.display, 'block');
        ending.element('confirm-yes').fire('click');
        assert.strictEqual(ending.eval('totalGuesses'), 0);
    }

    const cancelled = await createGame();
    cancelled.start();
    cancelled.element('confirm-yes').fire('click');
    assert.strictEqual(cancelled.eval('roundActive'), false);
    cancelled.start(['Albert Einstein']);
    assert.strictEqual(cancelled.eval('totalGuesses'), 0);
    assert.strictEqual(cancelled.element('word-description').hidden, false);

    const storage = new Map();
    const session = await createGame({}, storage);
    session.start(['pes', 'včela', 'orol']);
    session.element('reset-session').fire('click');
    assert.strictEqual(session.eval('usedWords.size'), 1, 'An active round was reset');
    session.element('skip-button').fire('click'); // Both displayed words count, including the skipped one.
    session.element('confirm-yes').fire('click'); // Cancelling must not return the visible word.
    assert.strictEqual(session.eval('usedWords.size'), 2);
    session.eval("loadWords('Príroda')");
    assert.strictEqual(session.eval("words.includes('včela') || words.includes('pes')"), false);
    session.eval("loadWords('Všetko')");
    assert.strictEqual(session.eval("words.includes('včela') || words.includes('pes')"), false);
    assert(session.element('session-counter').textContent.startsWith('Zobrazené slová: 2 /'));

    const refreshed = await createGame({}, storage);
    assert.strictEqual(refreshed.eval('usedWords.size'), 2, 'Refreshing lost the session');
    refreshed.eval("loadWords('Zvieratá')");
    assert.strictEqual(refreshed.eval("words.includes('pes') || words.includes('včela')"), false);
    refreshed.element('reset-session').fire('click');
    assert.strictEqual(refreshed.eval('usedWords.size'), 0);
    assert.strictEqual(refreshed.element('reset-session').disabled, true);
    refreshed.eval("loadWords('Zvieratá')");
    assert.strictEqual(refreshed.eval("words.includes('pes') && words.includes('včela')"), true);
    assert.strictEqual((await createGame({}, storage)).eval('usedWords.size'), 0);

    const exhausted = await createGame();
    exhausted.eval("allWords = { Všetko: null, A: ['pes', ' PES ', 'mačka'], B: ['mačka', 'orol'] }; selectCategory('A'); startGame(30);");
    exhausted.element('correct-button').fire('click');
    exhausted.element('incorrect-button').fire('click');
    assert.strictEqual(exhausted.eval('totalGuesses'), 2, 'Case variants were repeated');
    assert.strictEqual(exhausted.eval('roundActive'), false);
    assert(exhausted.element('end-reason').textContent.includes('nezostali'));
    exhausted.element('ok-button').fire('click');
    exhausted.eval("selectCategory('A')");
    assert.strictEqual(exhausted.element('category-selection').style.display, 'block');
    assert(exhausted.element('session-message').textContent.includes('všetky slová'));
    exhausted.eval("selectCategory('B'); startGame(30)");
    assert.strictEqual(exhausted.element('word-display').textContent, 'orol');
    exhausted.advance(30000);
    exhausted.tick();
    assert.strictEqual(exhausted.eval('usedWords.size'), 3, 'Timeout lost the displayed word');
    exhausted.eval("loadWords('Všetko')");
    assert.strictEqual(exhausted.eval('words.length'), 0);
    exhausted.element('reset-session').fire('click');
    exhausted.eval("loadWords('Všetko')");
    assert.strictEqual(exhausted.eval('words.length'), 3);

    for (const saved of ['not JSON', '{}', '[null, 5, "removed word", "PES"]']) {
        const invalid = await createGame({}, new Map([['hadaj-slova-used-v1', saved]]));
        invalid.start();
        assert.strictEqual(invalid.eval('roundActive'), true, 'Invalid storage prevented play');
    }
    const blocked = await createGame({}, new Map(), true);
    blocked.start(['pes']);
    blocked.element('correct-button').fire('click');
    blocked.eval("loadWords('Zvieratá')");
    assert.strictEqual(blocked.eval("words.includes('pes')"), false);

    for (const failure of ['http', 'network', 'json']) {
        const optional = await createGame({
            'data/words_metadata.json': failure,
            'data/word_descriptions.json': failure
        });
        assert(optional.element('categories').children.length > 0);
        optional.start();
        assert.strictEqual(optional.element('word-display').textContent, 'Franz Kafka');
        assert.strictEqual(optional.element('word-description').hidden, true);
    }
    const missingWords = await createGame({ 'data/words.json': 'http' });
    assert(missingWords.element('categories').textContent.includes('nepodarilo'));
    console.log(`Passed: ${Object.keys(descriptions).length} descriptions, clean data, session repeats/reset/storage, scoring, history difficulty filters and rankings, difficulty ratios and fallback, deadlines, modal transitions, restart, optional loading failures.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
