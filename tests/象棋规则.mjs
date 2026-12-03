import assert from 'node:assert/strict';
import {test} from 'node:test';
import {red, black, parseBoard, readMove, repetition} from '../lib/xiangqi-rules.mjs';

const redTurn = (board, check=false) => ({board, turn:red, check});
const blackTurn = (board, check=false) => ({board, turn:black, check});

// 摆一个棋盘，子们 = [[行, 列, 子], …]（行 1 在最上面、列 1 在最左边，跟网页上的叫法一致）。
// 没另外指定的话：红帅在 10 行 4 列、黑将在 1 行 6 列 —— 不同一条线，免得飞将干扰别的用例。
const 摆 = (子们 = []) => {
  const 格 = Array.from({length: 10}, () => Array(9).fill('.'));
  for (const [行, 列, 子] of 子们) 格[行 - 1][列 - 1] = 子;
  const 有 = 字 => 格.some(r => r.includes(字));
  if (!有('K')) 格[9][3] = 'K';
  if (!有('k')) 格[0][5] = 'k';
  return parseBoard(格.map(r => r.join('')).join('/'));
};
// readMove 的坐标是「列,行」，这里照样用 [行, 列] 写，免得看错
const 走 = (board, [起行, 起列], [到行, 到列]) =>
  readMove(board, `${起列},${起行}-${到列},${到行}`, red);

test('three repeats require moves by both sides', () => {
  const incomplete = [redTurn('A'), redTurn('A', true), redTurn('A', true)];
  assert.equal(repetition(incomplete, 'A', red), null);
});

test('one side loses for perpetual check inside the repeated interval', () => {
  const history = [redTurn('A'), blackTurn('B', true), redTurn('A'), blackTurn('B', true), redTurn('A')];
  assert.deepEqual(repetition(history, 'A', red), {winner:black, detail:'长将判负'});
  history.push(blackTurn('C'));
  assert.deepEqual(repetition(history, 'A', red), {winner:black, detail:'长将判负'});
});

test('threefold repetition remains a draw when neither or both sides give perpetual check', () => {
  for (const check of [false,true]) {
    const history = [redTurn('A'), blackTurn('B',check), redTurn('A',check), blackTurn('B',check), redTurn('A',check)];
    assert.deepEqual(repetition(history, 'A', red), {winner:null, detail:'三次重复局面'});
  }
});

test('马：憋马腿，腿上有子就走不了', () => {
  const 空 = 摆([[5, 5, 'H']]);
  assert.ok(走(空, [5, 5], [6, 7]), '马腿空着应该能走 2 进 1');

  // 5行5列 → 6行7列：先横走两格，蹩的是 5行6列
  const 堵腿 = 摆([[5, 5, 'H'], [5, 6, 'P']]);
  assert.equal(走(堵腿, [5, 5], [6, 7]), null, '马腿被堵还走出来了');
});

test('相：塞象眼，象眼有子不能飞，而且不能过河', () => {
  const 空 = 摆([[8, 3, 'E']]);
  assert.ok(走(空, [8, 3], [6, 5]), '象眼空着应该能飞');

  // 8行3列 → 6行5列，象眼在 7行4列
  const 塞眼 = 摆([[8, 3, 'E'], [7, 4, 'P']]);
  assert.equal(走(塞眼, [8, 3], [6, 5]), null, '象眼被塞还飞过去了');

  const 过河 = 摆([[6, 5, 'E']]);
  assert.equal(走(过河, [6, 5], [4, 3]), null, '相过河了');
});

test('炮：吃子要正好一个炮架，不吃子中间不能有子', () => {
  const 没架子 = 摆([[8, 2, 'C'], [8, 6, 'p']]);
  assert.equal(走(没架子, [8, 2], [8, 6]), null, '没有炮架也能吃子');

  const 有架子 = 摆([[8, 2, 'C'], [8, 4, 'P'], [8, 6, 'p']]);
  assert.ok(走(有架子, [8, 2], [8, 6]), '有一个炮架应该能吃');
  assert.equal(走(有架子, [8, 2], [8, 5]), null, '不吃子却隔着炮架走过去了');
});

test('飞将：把挡在两将之间的子走开就是送将', () => {
  // 两将都在 4 列，靠 5行4列 的红兵挡着
  const 挡着 = 摆([[1, 4, 'k'], [10, 4, 'K'], [5, 4, 'P']]);
  assert.ok(走(挡着, [5, 4], [4, 4]), '往前顶一格，还挡在中间，可以走');
  assert.equal(走(挡着, [5, 4], [5, 3]), null, '走开就让两将照面了');
});

test('兵：只能往前，过河才能横走，不能后退', () => {
  const 没河 = 摆([[7, 2, 'P']]);
  assert.ok(走(没河, [7, 2], [6, 2]), '兵应该能往前走');
  assert.equal(走(没河, [7, 2], [7, 3]), null, '没过河就横走');
  assert.equal(走(没河, [7, 2], [8, 2]), null, '兵后退了');

  const 过河 = 摆([[5, 2, 'P']]);
  assert.ok(走(过河, [5, 2], [5, 3]), '过河以后应该能横走');
});

test('士和帅：走不出九宫', () => {
  const 士 = 摆([[9, 4, 'A']]);
  assert.ok(走(士, [9, 4], [8, 5]), '士在九宫里斜走一格应该能走');
  assert.equal(走(士, [9, 4], [7, 6]), null, '士走出九宫了');

  const 帅 = 摆();
  assert.ok(走(帅, [10, 4], [9, 4]), '帅在九宫里直走一格应该能走');
  assert.equal(走(帅, [10, 4], [10, 3]), null, '帅走出九宫了');
});

test('车：中间有子就走不过去', () => {
  const 空 = 摆([[5, 5, 'R']]);
  assert.ok(走(空, [5, 5], [9, 5]), '同一列中间空着应该能直走');

  const 有子 = 摆([[5, 5, 'R'], [7, 5, 'P']]);
  assert.equal(走(有子, [5, 5], [9, 5]), null, '车穿过别的子了');
});
