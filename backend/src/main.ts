import 'reflect-metadata'
import 'dotenv/config'
import {NestFactory} from '@nestjs/core'
import {App} from './app'
NestFactory.create(App).then(async app=>{app.setGlobalPrefix("api");await app.listen(3000,"127.0.0.1")})
