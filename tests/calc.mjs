import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC} from '../core/emit.mjs'
import {filterProgram} from '../core/filter.mjs'

const source=readFileSync('examples/calc.nex','utf8')
const calc=filterProgram(source)
const answer=s=>Buffer.from(calc(Buffer.from(s))).toString()

test('calculator handles precedence, syntax errors, limits and a full document',()=>{
  const group=n=>'('.repeat(n)+'1'+')'.repeat(n)
  for(const [expr,expected] of [
    ['0xff + 0B11 * (8 - 2)',273],['12 / 3 * 2 - 12 / 4 / 3',7],
    ['2-3-4',-5],['5*-(-(-4))',-20],['-(-7 % 4) + (-7 / 4)',2],[' -\t- + 17\r\n',17],
    ['0xffffffff',-1],['0x80000000/-1',-2147483648],['-2147483648%-1',0],
    ['2147483647+1',-2147483648],['0b1000*-0X7',-56],['-(0)',0],
    ['4294967296','Число больше 32 бит'],['0x100000000','Число больше 32 бит'],
    ['0b1'+'0'.repeat(32),'Число больше 32 бит'],
    ['2/(-3+3)','Деление на ноль'],['8%0','Деление на ноль'],['4 4','Нужен оператор'],
    ['1\0+2','Нужен оператор'],['42(2)','Нужен оператор'],['(3','Не закрыта скобка'],
    ['0)','Лишняя скобка'],['()','Нужно число'],['','Нужно число'],['2+','Нужно число'],
    ['0x','Нужно число'],['0b2','Нужно число'],['--','Нужно число'],['(2*)','Нужно число'],
    [group(256),1],[group(257),'Слишком много скобок'],['1+'.repeat(4095)+'1 ',4096],
    ['1+('.repeat(128)+'9'+')'.repeat(128),137],['-'.repeat(8191)+'1',-1],
    ['0'.repeat(8191)+'7',7]
  ]) assert.equal(answer(expr),String(expected),expr.slice(0,40))
})

test('calculator on C and Wasm agrees with 2048 independent BigInt expression trees',()=>{
  let seed=12345678
  const next=limit=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return (seed>>>8)%limit
  }
  const i=x=>BigInt.asIntN(32,x)
  function expression(depth) {
    if (!depth || next(5)===0) {
      const n=BigInt(next(65536))*65536n+BigInt(next(65536))
      const [base,prefix]=[[10,''],[2,'0b'],[16,'0x']][next(3)]
      return [prefix+n.toString(base),i(n)]
    }
    const [left,a]=expression(depth-1)
    if (!next(6)) return ['-('+left+')',i(-a)]
    const [right,b]=expression(depth-1)
    const op='+-*/%'[next(b===0n?3:5)]
    const value=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:op==='/'?a/b:a%b
    return ['('+left+op+right+')',i(value)]
  }
  const inputs=[],expected=[]
  for(let n=0;n<2048;n++) {
    const [text,value]=expression(5)
    assert.equal(answer(text),String(value),text)
    inputs.push(text)
    expected.push(String(value))
  }
  writeFileSync('build/calc.c',emitC(parse(source))+`
    #include <stdio.h>
    #include <string.h>
    int main(void) {
      char line[8193];
      while (fgets(line,sizeof line,stdin)) {
        uint8_t out[8192]={0};
        unsigned n=nex_filter((uint8_t *)line,strlen(line),out);
        if(n>sizeof out || fwrite(out,1,n,stdout)!=n)return 1;
        putchar(10);
      }
    }`)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                      'build/calc.c','-o','build/calc'])
  const results=execFileSync('build/calc',{input:inputs.join('\n')+'\n',timeout:4500}).toString().trimEnd()
  assert.deepEqual(results.split('\n'),expected)
})
