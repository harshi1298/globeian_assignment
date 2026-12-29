import {Module,Controller,Get} from '@nestjs/common'
@Controller() class Health{@Get('health') ready(){return {ok:true}}}
@Module({controllers:[Health]}) export class App{}
