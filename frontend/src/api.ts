import axios from 'axios'
import {QueryClient} from '@tanstack/react-query'
export const api=axios.create({baseURL:'/api',timeout:12000})
export const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
export function message(e:unknown):string{return axios.isAxiosError(e)&&e.response?.data?.message||'Unable to connect. Please try again.'}
