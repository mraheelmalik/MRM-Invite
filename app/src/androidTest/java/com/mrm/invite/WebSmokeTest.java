package com.mrm.invite;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.Iterator;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** The whole app in the device's own WebView: the same pages a user sees. */
@RunWith(AndroidJUnit4.class)
public class WebSmokeTest {
    private final Instrumentation device = InstrumentationRegistry.getInstrumentation();

    private String run(MainActivity screen, String script) throws Exception {
        AtomicReference<String> answer = new AtomicReference<>("null");
        CountDownLatch done = new CountDownLatch(1);
        device.runOnMainSync(() -> screen.web.evaluateJavascript(script, value -> {
            answer.set(value);
            done.countDown();
        }));
        assertTrue("no answer from the page", done.await(30, TimeUnit.SECONDS));
        return answer.get();
    }

    private void waitFor(MainActivity screen, String condition, int seconds) throws Exception {
        for (int i = 0; i < seconds * 2; i++) {
            if ("true".equals(run(screen, condition))) return;
            Thread.sleep(500);
        }
        throw new AssertionError("timed out: " + condition);
    }

    private static final String CHECKS = "(async()=>{"
            + "const out={}, errs=[], wait=ms=>new Promise(r=>setTimeout(r,ms));"
            + "addEventListener('error',e=>errs.push(e.message));"
            + "addEventListener('unhandledrejection',e=>errs.push(String(e.reason)));"
            + "const step=async(name,fn)=>{try{out[name]=await fn()}catch(e){out[name]=String(e)}};"
            + "await step('templates',async()=>{for(const k of Object.keys(TEMPLATES)){await create(template(k));setTime(2)}return true});"
            + "await step('mrm',()=>JSON.stringify(fromMrm(toMrm(P,assets)).project)===JSON.stringify(P));"
            + "await step('tmrm',()=>JSON.stringify(fromTmrm(toTmrm(P,assets)).project)===JSON.stringify(P));"
            + "await step('storage',async()=>(await allDrafts()).length>=Object.keys(TEMPLATES).length);"
            + "await step('backup',async()=>(await makeBackup()).files.length===1);"
            + "await step('tint',()=>{const c=document.createElement('canvas');c.width=c.height=4;const g=c.getContext('2d');"
            + "g.fillStyle='#ff0000';g.fillRect(0,0,4,4);g.globalCompositeOperation='color';g.fillStyle='#00ff00';g.fillRect(0,0,4,4);"
            + "const d=g.getImageData(1,1,1,1).data;return d[1]>d[0]});"
            + "await step('play',async()=>{P.opening='none';setTime(0);play();await wait(2500);const t=T;pause();return t>1});"
            + "await step('opening',async()=>{P.opening='envelope';setTime(0);play();await wait(600);const held=T;await wait(2500);const t=T;pause();return held===0&&t>0.5});"
            + "await step('video',async()=>{P.duration=3;for(const L of P.layers){L.end=Math.min(L.end,3);L.start=Math.min(L.start,2)}"
            + "let got=null;const keep=deliver;deliver=async b=>{got=b};setTime(0);await exportVideo();"
            + "for(let i=0;i<60&&!got;i++)await wait(500);deliver=keep;out.videoType=got?got.type:'none';out.videoBytes=got?got.size:0;return !!got&&got.size>5000});"
            + "out.errors=errs.join(' | ');window.smoke=JSON.stringify(out)})();0";

    @Test
    public void appWorksInTheDeviceWebView() throws Exception {
        Context app = device.getTargetContext();
        MainActivity screen = (MainActivity) device.startActivitySync(
                new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        waitFor(screen, "typeof template === 'function' && typeof makeBackup === 'function'", 60);
        run(screen, CHECKS);
        waitFor(screen, "typeof window.smoke === 'string'", 150);
        JSONObject out = new JSONObject((String) new JSONTokener(run(screen, "window.smoke")).nextValue());
        for (Iterator<String> names = out.keys(); names.hasNext(); ) {
            String name = names.next();
            Log.i("ShrinkerTest", "app check " + name + " = " + out.get(name));
        }
        for (String name : new String[]{"templates", "mrm", "tmrm", "storage", "backup", "tint", "play", "opening", "video"})
            assertEquals(name, "true", String.valueOf(out.get(name)));
        assertEquals("page errors", "", out.getString("errors"));
        screen.finish();
    }

    /** A file a chat app hands over, such as a backup, is offered to this app. */
    @Test
    public void chatAttachmentsOpenHere() {
        Context app = device.getTargetContext();
        Intent view = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(Uri.parse("content://chat.example/file/1"), "application/octet-stream")
                .addCategory(Intent.CATEGORY_DEFAULT)
                .setPackage(app.getPackageName());
        ResolveInfo found = app.getPackageManager().resolveActivity(view, 0);
        assertTrue("not offered", found != null);
        assertEquals(MainActivity.class.getName(), found.activityInfo.name);
    }
}
