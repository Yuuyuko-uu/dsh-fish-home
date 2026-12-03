import {black, parseBoard, readMove} from './xiangqi-rules.mjs';
export const gameNames = Object.freeze({rps:'石头剪刀布', blackjack:'二十一点', roulette:'珍珠转盘', gomoku:'五子棋', xiangqi:'中国象棋'});
export const gameToolDescription = '轮到你时，用最新的出招码 ticket 提交一次 move。猜拳 rock/scissors/paper，本手互相保密。二十一点 hit/stand；超 21 爆牌，领先且未爆牌即结算。五子棋用列,行（1 到 15），局面按双方列出坐标；密集时用黑X白O、.为空的逐行棋盘。珍珠转盘 self/other，珍珠扣目标护盾，空壳翻给自己可连手；换壳用 swap:other 或 swap:self，偷看用 peek:other:self（两段分别为有珍珠和空壳时的目标）。中国象棋执黑，用「起列,起行-终列,终行」，左上为 1,1。工具只接受当前出招码，会等待网页回执。';
const gestureNames = {rock:'石头', scissors:'剪刀', paper:'布'};
export function describeTurn(game, state, actor) {
  if (game==='rps') {
    if (!state.history.length) return '首手，双方手势保密。';
    const last = state.history.at(-1);
    return `上一手：你${gestureNames[last[0]]}，${actor}${gestureNames[last[1]]}。`;
  }
  if (game==='blackjack') return `你 ${state.you} 点${state.soft?'（A 按 11 计）':''}，${actor} ${state.other} 点。`;
  if (game==='roulette') {
    const items = [state.peek && '偷看',state.swap && '换壳'].filter(Boolean);
    return `余 ${state.pearl} 珍珠、${state.empty} 空壳；护盾你 ${state.you}、${actor} ${state.other}${items.length?'；可用'+items.join('、'):''}。`;
  }
  if(game==='xiangqi')return '你执黑。棋盘自上到下，大写红、小写黑，R车 H马 E象 A士 K将 C炮 P兵，.为空：\n'+state.board.replaceAll('/','\n');
  const stones = {X:[],O:[]};
  state.board.split('/').forEach((row,y)=>Array.from(row).forEach((stone,x)=>{
    if (stone!=='.') stones[stone].push(`${x+1},${y+1}`);
  }));
  const positions = `黑（${actor}）：${stones.X.join(' ') || '无'}；白（你）：${stones.O.join(' ') || '无'}。`;
  return positions.length < state.board.length ? positions : `棋盘（左上 1,1）：\n${state.board.replaceAll('/','\n')}`;
}

const games = new Set(['rps','blackjack','roulette','gomoku','xiangqi']);
export const isGame = game => games.has(game);
const gestures = new Set(['rock','scissors','paper']);
const int = (n,min,max) => Number.isInteger(n) && n>=min && n<=max;

function visibleState(game,s) {
  if (game === 'rps' && Array.isArray(s?.history) && s.history.length <= 8 && s.history.every(x=>Array.isArray(x)&&x.length===2&&x.every(y=>gestures.has(y)))) {
    return {history:s.history};
  }
  if (game === 'blackjack' && int(s?.you,0,21) && int(s?.other,0,21) && typeof s.soft==='boolean') {
    return {you:s.you,other:s.other,soft:s.soft};
  }
  if(game==='xiangqi'&&parseBoard(s?.board))return {board:s.board};
  if (game === 'gomoku' && typeof s?.board==='string' && s.board.length===239 && /^(?:[.XO]{15}\/){14}[.XO]{15}$/.test(s.board)) {
    return {board:s.board};
  }
  if (game === 'roulette' && int(s?.pearl,0,7) && int(s?.empty,0,7) && s.pearl+s.empty>=1 && s.pearl+s.empty<=7 && int(s.you,1,3) && int(s.other,1,3) && [s.peek,s.swap,s.otherPeek,s.otherSwap].every(b=>typeof b==='boolean')) {
    return {pearl:s.pearl,empty:s.empty,you:s.you,other:s.other,peek:s.peek,swap:s.swap,otherPeek:s.otherPeek,otherSwap:s.otherSwap};
  }
  throw new Error('局面格式不对。');
}
export function checkGameState(game,s) { return visibleState(game,s); }

export function legalMove(game, state, move) {
  if (game==='rps') return gestures.has(move);
  if (game==='blackjack') return move==='hit'||move==='stand';
  if (game==='roulette') return /^(self|other)$/.test(move) || (state.swap && /^swap:(self|other)$/.test(move)) || (state.peek && /^peek:(self|other):(self|other)$/.test(move));
  if(game==='xiangqi')return Boolean(readMove(parseBoard(state.board),move,black));
  const cells = /^(?:[1-9]|1[0-5]),(?:[1-9]|1[0-5])$/.test(move) && move.split(',').map(Number);
  return Boolean(cells && state.board[(cells[1]-1)*16+cells[0]-1]==='.');
}
