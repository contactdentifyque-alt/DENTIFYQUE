const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
const b64url = s => { const v=s.replace(/-/g,"+").replace(/_/g,"/"); return Uint8Array.from(atob(v+"=".repeat((4-v.length%4)%4)), c => c.charCodeAt(0)); };
const decode = s => JSON.parse(new TextDecoder().decode(b64url(s)));
async function isAdmin(request, env) {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
  try {
    const [h,p,s] = token.split(".");
    const header = decode(h), claims = decode(p);
    const issuer = "https://" + env.ACCESS_TEAM_DOMAIN;
    if (claims.iss !== issuer || !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUD)) return false;
    if ((claims.email || "").toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return false;
    const jwksRes = await fetch(issuer + "/cdn-cgi/access/certs");
    if (!jwksRes.ok) return false;
    const jwks = await jwksRes.json();
    const jwk = jwks.keys.find(k => k.kid === header.kid);
    if (!jwk || header.alg !== "RS256") return false;
    const key = await crypto.subtle.importKey("jwk", jwk, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(h+"."+p)) &&
      claims.exp > Math.floor(Date.now()/1000) && claims.iat <= Math.floor(Date.now()/1000)+60;
  } catch { return false; }
}
const required = (v,n) => typeof v === "string" && v.trim().length > 0 && v.length <= n;
export default {
 async fetch(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers:{"access-control-allow-origin":url.origin,"access-control-allow-methods":"GET,POST,PATCH,PUT,DELETE,OPTIONS","access-control-allow-headers":"Content-Type,Cf-Access-Jwt-Assertion","access-control-max-age":"86400"}});
  try {
   if ((path === "/admin" || path === "/admin/" || path === "/admin.html") && request.method === "GET") { if (!(await isAdmin(request,env))) return json({error:"Unauthorized"},401); return env.ASSETS.fetch(new Request(new URL("/admin.html",request.url),request)); }
   if (path === "/api/apply" && request.method === "POST") {
    const b = await request.json();
    const fields = ["full_name","email","professional_title","institution","city_country","biography","topic"];
    if (!fields.every(k => required(b[k], k==="biography"||k==="topic"?5000:250)) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) || b.consent !== true) return json({error:"Please complete all required fields."},400);
    await env.DB.prepare("INSERT INTO applications (full_name,email,professional_title,institution,city_country,profile_url,biography,topic,consent) VALUES (?,?,?,?,?,?,?,?,1)")
      .bind(b.full_name.trim(),b.email.trim(),b.professional_title.trim(),b.institution.trim(),b.city_country.trim(),String(b.profile_url||"").slice(0,500),b.biography.trim(),b.topic.trim()).run();
    return json({ok:true,message:"Application received. Thank you."},201);
   }
   if (path === "/api/products" && request.method === "GET") {\n    const {results=[]}=await env.DB.prepare("SELECT id,name,category,description,image_url,specifications,availability,price FROM products ORDER BY updated_at DESC").all(); return json(results);\n   }\n   if (path === "/api/content" && request.method === "GET") {
    const {results=[]}=await env.DB.prepare("SELECT section,payload FROM content").all();
    return json(Object.fromEntries(results.map(x=>[x.section,JSON.parse(x.payload)])));
   }
   if (path.startsWith("/api/admin/")) {
    if (!(await isAdmin(request,env))) return json({error:"Unauthorized"},401);
    if (path === "/api/admin/applications" && request.method === "GET") {
      const {results=[]}=await env.DB.prepare("SELECT * FROM applications ORDER BY created_at DESC LIMIT 200").all(); return json(results);
    }
    const appMatch=path.match(/^\/api\/admin\/applications\/(\d+)$/);
    if (appMatch && request.method === "PATCH") {
      const b=await request.json(); if (!["new","reviewing","accepted","rejected"].includes(b.status)) return json({error:"Invalid status"},400);
      await env.DB.prepare("UPDATE applications SET status=? WHERE id=?").bind(b.status,Number(appMatch[1])).run(); return json({ok:true});
    }
    if (path === "/api/admin/content" && request.method === "GET") {
      const {results=[]}=await env.DB.prepare("SELECT section,payload,updated_at FROM content").all(); return json(results.map(x=>({...x,payload:JSON.parse(x.payload)})));
    }
    const contentMatch=path.match(/^\/api\/admin\/content\/([a-z-]+)$/);
    if (contentMatch && request.method === "PUT") {
      const payload=await request.json(); const value=JSON.stringify(payload);
      if (value.length>50000) return json({error:"Content too large"},413);
      await env.DB.prepare("INSERT INTO content(section,payload,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(section) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP").bind(contentMatch[1],value).run(); return json({ok:true});
    }
    if (path === "/api/admin/products" && request.method === "GET") {
      const {results=[]}=await env.DB.prepare("SELECT * FROM products ORDER BY updated_at DESC").all(); return json(results);
    }
    if (path === "/api/admin/products" && request.method === "POST") {
      const b=await request.json(); if(!required(b.name,180)||!required(b.category,100)) return json({error:"Name and category are required."},400);
      const r=await env.DB.prepare("INSERT INTO products(name,category,description,price,image_url,specifications,availability) VALUES(?,?,?,?,?,?,?)").bind(b.name.trim(),b.category.trim(),String(b.description||"").slice(0,5000),String(b.price||"").slice(0,100),String(b.image_url||"").slice(0,1000),String(b.specifications||"").slice(0,5000),String(b.availability||"Enquire").slice(0,100)).run();
      return json({ok:true,id:r.meta.last_row_id},201);
    }
    const productMatch=path.match(/^\/api\/admin\/products\/(\d+)$/);
    if (productMatch && request.method === "PATCH") {
      const b=await request.json(); await env.DB.prepare("UPDATE products SET name=?,category=?,description=?,price=?,image_url=?,specifications=?,availability=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(String(b.name||"").slice(0,180),String(b.category||"").slice(0,100),String(b.description||"").slice(0,5000),String(b.price||"").slice(0,100),String(b.image_url||"").slice(0,1000),String(b.specifications||"").slice(0,5000),String(b.availability||"Enquire").slice(0,100),Number(productMatch[1])).run(); return json({ok:true});
    }
    if (productMatch && request.method === "DELETE") { await env.DB.prepare("DELETE FROM products WHERE id=?").bind(Number(productMatch[1])).run(); return json({ok:true}); }
   }
   if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
   return json({error:"Not found"},404);
  } catch (e) { return json({error:"Server error"},500); }
 }
};
