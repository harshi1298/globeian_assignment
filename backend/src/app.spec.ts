import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Db} from './db'
import {ingest} from './import'
import {view,plus,risk,valid} from './calendar'
const folder=mkdtempSync(join(tmpdir(),'paper-test-'))
process.env.DATABASE_URL='file:'+join(folder,'test.db').replaceAll('\\','/')
const db=new Db({datasourceUrl:process.env.DATABASE_URL})
const rows=JSON.parse(readFileSync('../data/orders.json','utf8'))
beforeAll(async()=>{
for(const sql of readFileSync('prisma/migrations/20261229212050_initial/migration.sql','utf8').split(';'))if(sql.trim())await db.$executeRawUnsafe(sql)
await ingest(db,rows)
})
afterAll(async()=>{await app.close();await db.$disconnect();rmSync(folder,{recursive:true,force:true})})
test('calendar boundaries',()=>{
for(const d of [8,9,10])expect(plus('2027-01-'+String(d).padStart(2,'0'),1)).toBe('2027-01-11')
expect(plus('2026-12-31',1)).toBe('2027-01-01')
expect(valid('2027-02-29')).toBe(false)
expect(['08','11','12','13','14'].map(d=>risk('ON_HOLD','2027-01-'+d))).toEqual(['LATE','AT_RISK','AT_RISK','AT_RISK','ON_TRACK'])
})
test('official deadlines and seed idempotency',async()=>{
await ingest(db,rows)
const a=(await db.order.findMany({orderBy:{reference:'asc'}})).map(view)
expect(a.map(o=>o.dueDate)).toEqual('07 11 12 18 30 15 13 13 06 08 22 08'.split(' ').map(d=>d==='30'?'2026-12-30':'2027-01-'+d))
expect(['LATE','AT_RISK','ON_TRACK','COMPLETED'].map(k=>a.filter(o=>o.risk===k).length)).toEqual([4,4,3,1])
expect(a[8].dataQualityFlags).toHaveLength(1)
expect(await db.importQuarantine.count()).toBe(0)
})
test('quarantine is idempotent',async()=>{
for(let i=0;i<2;i++)await ingest(db,[null,{...rows[0],customerName:'Conflict'},{...rows[1],receivedOn:'invalid'}],'test')
expect(await db.importQuarantine.count()).toBe(3)
expect(await db.order.count()).toBe(12)
})
import request from 'supertest'
import {NestFactory} from '@nestjs/core'
import {App,configure} from './app'
import type {INestApplication} from '@nestjs/common'
let app:INestApplication
const http=()=>request(app.getHttpServer())
beforeAll(async()=>{app=configure(await NestFactory.create(App,{logger:false}));await app.init()})

test('private pair lookup and normalized email',async()=>{
const lookup=(reference:string,email:string)=>http().post('/api/tracking').send({reference,email})
for(const i of [2,3,6,7,8]){
const res=await lookup(rows[i].reference.toLowerCase(),rows[i].email.trim().toLowerCase()).expect(200).expect('Cache-Control','no-store')
expect(Object.keys(res.body).sort()).toEqual(['reference','service','status','targetDate'])
expect(res.body.reference).toBe(rows[i].reference)
}
expect((await lookup('PT-9999',rows[0].email).expect(404)).body).toEqual((await lookup('PT-1001',rows[1].email).expect(404)).body)
await lookup('PT-1001','bad').expect(400)
})

