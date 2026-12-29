import {Controller,Get,Query,Param,NotFoundException,Injectable,Module} from '@nestjs/common'
import {IsIn,IsOptional} from 'class-validator'
import {Allow,AuthModule} from './auth'
import {Db} from './db'
import {stages,today,view} from './calendar'
const risks=['LATE','AT_RISK','ON_TRACK','COMPLETED']
class Filter{
@IsOptional() @IsIn(stages) stage?:string
@IsOptional() @IsIn(risks) risk?:string
}
@Injectable() export class Orders{
constructor(readonly db:Db){}
async all(){return (await this.db.order.findMany({orderBy:{reference:'asc'}})).map(view)}
async detail(reference:string){
const order=await this.db.order.findUnique({where:{reference}})
if(!order)throw new NotFoundException('Order not found.')
return view(order)}
async list(filter:Filter){
const all=await this.all()
const orders=all.filter(o=>(!filter.stage||o.stage===filter.stage)&&(!filter.risk||o.risk===filter.risk))
return {businessDate:today,summary:{TOTAL:all.length,OPEN:all.filter(o=>o.stage!=='DELIVERED').length,...Object.fromEntries(risks.map(r=>[r,all.filter(o=>o.risk===r).length]))},matchedCount:orders.length,orders}
}}
@Controller('orders') @Allow() class OrderRoutes{
constructor(private service:Orders){}
@Get() list(@Query() filter:Filter){return this.service.list(filter)}
@Get(':reference') detail(@Param('reference') ref:string){return this.service.detail(ref)}
}
@Module({imports:[AuthModule],controllers:[OrderRoutes],providers:[Orders],exports:[Orders]})export class OrdersModule{}
