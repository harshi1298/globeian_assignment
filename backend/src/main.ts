import 'reflect-metadata'
import 'dotenv/config'
import {NestFactory} from '@nestjs/core'
import {App,configure} from './app'
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32||!process.env.ORIGIN)throw Error('Run npm run setup')
NestFactory.create(App).then(async app=>{configure(app);await app.listen(3000,"127.0.0.1")})
