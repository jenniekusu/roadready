import assert from "node:assert/strict";
import {createResponseLog} from "../lib/response-log.ts";
import {parseReading, readRoad, ReadingError} from "../lib/astra-road.ts";

const pose = (hand, head = "forward") => ({hand, head, bodyVisible:true, calibrated:true, wheel:false, steering:0});

const log = createResponseLog();
log.record(10,pose("left","right"));
log.record(10.1,pose("left","right"));
log.record(10.2,pose("brake","right"));
log.record(10.3,pose("brake"));
log.pause();
log.record(11,pose("brake"));
assert.deepEqual(log.report().events, [
  {action:"look right", start:10, end:10.2},
  {action:"signal left", start:10, end:10.2},
  {action:"brake",start:10.2,end:10.3},
  {action:"brake",start:11,end:11},
]);

const wheelLog = createResponseLog();
const grip = (steering, head = "forward") => ({...pose("idle", head), wheel:true, steering});
wheelLog.record(1, grip(0));
wheelLog.record(1.1, grip(-17, "right"));
wheelLog.record(1.2, grip(-23, "right"));
wheelLog.record(1.3, grip(12));
wheelLog.record(1.4, grip(0));
wheelLog.record(1.5, {...grip(-10), wheel:false});
wheelLog.record(1.6, {...grip(-15), hand:"right"});
wheelLog.record(1.7, {...grip(20), hand:"brake"});
wheelLog.record(1.8, grip(0));
assert.deepEqual(wheelLog.report().events, [
  {action:"look right", start:1.1, end:1.2},
  {action:"steer left", start:1.1, end:1.3},
  {action:"steer right", start:1.3, end:1.4},
  {action:"signal right", start:1.6, end:1.7},
  {action:"brake", start:1.7, end:1.8},
]);
assert.equal(wheelLog.report().faceTimes.length, 9);

assert.throws(()=>parseReading("invalid"), ReadingError);
assert.throws(()=>parseReading('{"direction":"bogus"}'), ReadingError);
const reply = {direction:"right_to_left",subject:"white car",observation:"A car crossed."};
assert.deepEqual(parseReading(JSON.stringify(reply)),reply);
for (const invalid of [
  {question:"Which side?"},
  {observation:"Which side?"},
  {observation:"  "},
  {direction:"bogus"},
  {subject:null},
]) assert.throws(()=>parseReading(JSON.stringify({...reply, ...invalid})),ReadingError);
console.log("Paused reactions, camera steering and road-only model output guards passed.");

// Optional local contract test. An injected fetch returns fixtures; no external request.
if (process.argv.includes("--clip")) {
  process.env.OPENAI_API_KEY = "fixture-only";
  delete process.env.ROADREADY_LOCAL_CONFIG;
  let fail = false;
  globalThis.fetch = async (url, init) => {
    assert.equal(url,"https://api.openai.com/v1/responses");
    const body=JSON.parse(init.body);
    assert.equal(body.model,"gpt-6.3-astra");
    assert.equal(body.store,false);
    assert.equal(init.redirect,"error");
    assert.equal(body.input.length,1);
    const schema = body.text.format.schema;
    assert.equal(schema.additionalProperties,false);
    assert.deepEqual(schema.required,Object.keys(reply));
    assert.deepEqual(Object.keys(schema.properties),Object.keys(reply));
    const content = body.input[0].content;
    assert.doesNotMatch(content[0].text,/question|quiz|\?/i);
    assert.match(content[0].text,/only visible road evidence/);
    const images = content.filter(item => item.type === "input_image");
    assert.equal(images.length, fail ? 3 : 6);
    assert.equal(content.length,1 + images.length * 2);
    images.forEach((image,i) => {
      assert.equal(content[2*i+2], image);
      const time = (fail ? 1.1 : 12.1) + i * 1.9 / (images.length - 1);
      assert.deepEqual(content[2*i+1],{type:"input_text",text:time.toFixed(2) + "s"});
    });
    assert.ok(images.every(i => i.image_url.startsWith("data:image/jpeg;base64,/9j/")));
    assert.equal(content.at(-2).text, fail ? "3.00s" : "14.00s");
    if (fail) return Response.json({error:{code:"billing_not_active"}},{status:429});
    return Response.json({status:"completed", output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(reply)}]}]});
  };
  const read = await readRoad(12.1,14,6);
  assert.equal(read.observation,reply.observation);
  assert.equal("question" in read,false);
  fail = true;
  await assert.rejects(()=>readRoad(1.1,3,3), /billing/);
  console.log("Road frames + simulated success and billing responses passed.");
}
