import axios from 'axios';
const api=axios.create({baseURL:'/api',withCredentials:true,headers:{'Content-Type':'application/json'}});
let csrfToken=null;
api.interceptors.request.use(async config=>{
  if(['post','put','patch','delete'].includes((config.method||'').toLowerCase())){
    if(!csrfToken){const response=await api.get('/csrf');csrfToken=response.csrf_token;}
    config.headers['X-CSRF-Token']=csrfToken;
  }
  return config;
});
api.interceptors.response.use(r=>r.data,e=>{if(e.response?.status===403 && String(e.response?.data?.message||'').includes('Security token'))csrfToken=null;return Promise.reject(e.response?.data||{message:e.message});});
export default api;
