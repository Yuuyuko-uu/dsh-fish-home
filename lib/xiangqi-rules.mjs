// Xiangqi board, black (lowercase) at the top and red (uppercase) at the bottom.
const width=9, height=10;
export const initialBoard='rheakaehr/........./.c.....c./p.p.p.p.p/........./........./P.P.P.P.P/.C.....C./........./RHEAKAEHR'.replaceAll('/','');
export const red='red', black='black';
export const opponent=side=>side===red?black:red;
export const sideOf=piece=>piece==='.'||!piece?null:piece===piece.toUpperCase()?red:black;
export const boardText=board=>board.match(/.{9}/g).join('/');
export const moveText=(from,to)=>`${from%width+1},${Math.floor(from/width)+1}-${to%width+1},${Math.floor(to/width)+1}`;
export const pieces={K:'帥',A:'仕',E:'相',H:'馬',R:'車',C:'炮',P:'兵',k:'將',a:'士',e:'象',h:'馬',r:'車',c:'砲',p:'卒'};
export function parseBoard(text){
  if(typeof text!=='string'||!/^(?:[.rheakcpRHEAKCP]{9}\/){9}[.rheakcpRHEAKCP]{9}$/.test(text))return null;
  const board=text.replaceAll('/','');
  for(const king of ['K','k']){
    const i=board.indexOf(king);
    if(i<0||i!==board.lastIndexOf(king)||!palace(i%width,Math.floor(i/width),sideOf(king)))return null;
  }
  return board;
}
const palace=(x,y,side)=>x>=3&&x<=5&&(side===red?y>=7:y<=2);
const crossed=(y,side)=>side===red?y<=4:y>=5;
function blockers(board,x,y,tx,ty){
  const dx=Math.sign(tx-x),dy=Math.sign(ty-y);
  let count=0;
  for(let i=x+dx,j=y+dy;i!==tx||j!==ty;i+=dx,j+=dy)if(board[j*width+i]!=='.')count++;
  return count;
}
function reaches(board,from,to){
  if(from===to)return false;
  const piece=board[from], target=board[to], side=sideOf(piece);
  if(!side||sideOf(target)===side)return false;
  const x=from%width,y=Math.floor(from/width),tx=to%width,ty=Math.floor(to/width);
  const dx=tx-x,dy=ty-y,a=Math.abs(dx), b=Math.abs(dy);
  switch(piece.toLowerCase()){
    case 'k': return (a+b===1&&palace(tx,ty,side)) || (dx===0&&target.toLowerCase()==='k'&&!blockers(board,x,y,tx,ty));
    case 'a': return a===1&&b===1&&palace(tx,ty,side);
    case 'e': return a===2&&b===2&&!crossed(ty,side)&&board[(y+dy/2)*width+x+dx/2]==='.';
    case 'h': return a*b===2&&board[(y+(b===2?dy/2:0))*width+x+(a===2?dx/2:0)]==='.';
    case 'r': return (!a||!b)&&blockers(board,x,y,tx,ty)===0;
    case 'c': return (!a||!b)&&blockers(board,x,y,tx,ty)===(target==='.'?0:1);
    case 'p': return (!a&&dy===(side===red?-1:1)) || (crossed(y,side)&&a===1&&!b);
    default: return false;
  }
}
export function checked(board,side){
  const king=board.indexOf(side===red?'K':'k');
  if(king<0)return true;
  for(let i=0;i<board.length;i++)if(sideOf(board[i])===opponent(side)&&reaches(board,i,king))return true;
  return false;
}
export function placed(board,from,to){
  const cells=board.split('');cells[to]=cells[from];cells[from]='.';
  return cells.join('');
}
function legal(board,from,to,side){
  return Number.isInteger(from)&&from>=0&&from<90&&Number.isInteger(to)&&to>=0&&to<90&&sideOf(board[from])===side&&
    board[to].toLowerCase()!=='k'&&reaches(board,from,to)&&!checked(placed(board,from,to),side);
}
export function readMove(board,move,side){
  const m=/^([1-9]),(10|[1-9])-([1-9]),(10|[1-9])$/.exec(move);
  if(!m)return null;
  const from=(+m[2]-1)*width+(+m[1]-1), to=(+m[4]-1)*width+(+m[3]-1);
  return legal(board,from,to,side)?{from,to}:null;
}
export function movesFor(board,side,only){
  const moves=[];
  for(let from=0;from<width*height;from++){
    if((only!==undefined&&only!==from)||sideOf(board[from])!==side)continue;
    for(let to=0;to<width*height;to++)if(legal(board,from,to,side))moves.push({from,to});
  }
  return moves;
}
export function repetition(history,board,turn){
  const match=[];
  history.forEach((entry,i)=>{if(entry.board===board&&entry.turn===turn)match.push(i);});
  if(match.length<3)return null;
  const span=history.slice(match.at(-3)+1,match.at(-1)+1);
  const redMoves=span.filter(position=>position.turn===black);
  const blackMoves=span.filter(position=>position.turn===red);
  if(!redMoves.length || !blackMoves.length)return null;
  const redChecks=redMoves.every(position=>position.check===true);
  const blackChecks=blackMoves.every(position=>position.check===true);
  if(redChecks!==blackChecks)return {winner:redChecks?black:red,detail:'长将判负'};
  return {winner:null,detail:'三次重复局面'};
}
