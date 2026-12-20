import {oscillatorTable} from '../core/tones.mjs'
const table=oscillatorTable()
console.log('static uint8_t oscillators[2080]={')
for(let i=0;i<table.length;i+=16) console.log(table.subarray(i,i+16).join(',')+',')
console.log('};')
