import { test } from "node:test";import assert from "node:assert/strict";
import {priority,canTransition,haversine} from "./lib.js";
test("priority caps at 100 and considers safety",()=>{assert.equal(priority(5,50,10,true),100);assert.equal(priority(2,0,0,false),16);});
test("status transitions prohibit skipping",()=>{assert.equal(canTransition("SUBMITTED","RESOLVED"),false);assert.equal(canTransition("IN_PROGRESS","RESOLVED"),true);});
test("distance in metres",()=>{assert.ok(haversine(18.52,73.85,18.5205,73.85)>50);});
