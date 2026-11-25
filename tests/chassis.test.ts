import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import {Car,createWorld,idle,type ChassisId} from '../src/physics'
await R.init()
test('P08 first three chassis use their own mass and wheel geometry on road, grass and dirt',()=>{
 const results=[]
 for(const id of ['V01','V02','V03'] as ChassisId[]){
   const speeds:Record<string,number>={}
   for(const surface of ['road','grass','dirt'] as const){
     const world=createWorld(),car=new Car(world,0,0,0,()=>surface,id)
     for(let k=0;k<1200;k++){car.step({...idle(),gas:k>180?1:0});world.step()}
     assert.ok(car.contacts===4 && Math.abs(car.speed)>10)
     assert.ok(Math.abs(car.body.mass()-car.config.mass)<.01)
     assert.ok(Math.abs(car.body.translation().y-car.config.com)<.05)
     speeds[surface]=car.speed;world.free()
   }
   assert.ok(speeds.grass<speeds.road&&speeds.dirt<speeds.road)
   results.push({id,speeds,grassRetention:speeds.grass/speeds.road})
 }
 assert.ok(results[1].grassRetention>results[0].grassRetention+.15)
 writeFileSync('reports/physics/v01-r1/P08-chassis.json',JSON.stringify(results,null,2))
})
