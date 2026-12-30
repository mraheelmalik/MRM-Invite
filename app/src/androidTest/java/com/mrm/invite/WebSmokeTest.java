package com.mrm.invite;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.ActivityManager;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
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
            + "await step('tune',async()=>{addTune('festive');await wait(1500);const ok=!audio.paused&&audio.currentTime>0;pause();P.music='';return ok});"
            + "await step('replies',()=>{saveGuests({...guestList(),names:'Ali\\nSara'});setReply({name:'Ali',phone:''},3);replySheet();const ok=replyTotals().people===3&&guestTable().includes('Coming,3');closeSheet();return ok});"
            + "await step('typing',async()=>{const t=P.layers.find(l=>l.type==='text');select(t.id);editWords();await wait(300);const ok=!!document.getElementById('typeFont')&&document.activeElement.id==='textWords';await document.fonts.load('32px \\\"MRM Italiana\\\"');const font=document.fonts.check('32px \\\"MRM Italiana\\\"');open_('');select('');return ok&&font});"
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
        for (String name : new String[]{"templates", "mrm", "tmrm", "storage", "backup", "tint", "tune", "replies", "typing", "play", "opening", "video"})
            assertEquals(name, "true", String.valueOf(out.get(name)));
        assertEquals("page errors", "", out.getString("errors"));
        exportedVideoIsMp4(screen);
        screen.finish();
    }

    // A card with music, exported the way the app really does it, must end up as H.264 and AAC.
    private void exportedVideoIsMp4(MainActivity screen) throws Exception {
        File shared = new File(device.getTargetContext().getCacheDir(), "shared");
        File mp4 = new File(shared, "smoke.mp4");
        mp4.delete();
        run(screen, "(()=>{const n=8000*3,b=new Uint8Array(44+n*2),v=new DataView(b.buffer);"
                + "const put=(at,s)=>[...s].forEach((c,i)=>b[at+i]=c.charCodeAt(0));"
                + "put(0,'RIFF');v.setUint32(4,36+n*2,true);put(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);"
                + "v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,n*2,true);"
                + "for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i*.35)*12000,true);"
                + "let s='';for(const x of b)s+=String.fromCharCode(x);"
                + "assets.ismoke='data:audio/wav;base64,'+btoa(s);P.music='ismoke';P.name='smoke';P.opening='none';P.duration=3;setTime(0);exportVideo()})();0");
        long began = System.currentTimeMillis(), size = -1;
        // once the MP4 is being made, the user goes to another app; the service has to carry it on
        boolean service = false;
        while (!(service && mp4.exists()) && System.currentTimeMillis() - began < 90_000) {
            Thread.sleep(50);
            service |= workServiceInForeground();
        }
        assertTrue("no foreground service while the MP4 was made", service);
        screen.moveTaskToBack(true);
        // wait until the file is there and has stopped growing
        while (System.currentTimeMillis() - began < 150_000) {
            Thread.sleep(3000);
            if (mp4.length() > 0 && mp4.length() == size) break;
            size = mp4.length();
        }
        assertTrue("no mp4 was made; files: " + java.util.Arrays.toString(shared.list()), mp4.length() > 5000);
        MediaExtractor tracks = new MediaExtractor();
        tracks.setDataSource(mp4.getAbsolutePath());
        StringBuilder kinds = new StringBuilder();
        for (int i = 0; i < tracks.getTrackCount(); i++) kinds.append(tracks.getTrackFormat(i).getString(MediaFormat.KEY_MIME)).append(' ');
        tracks.release();
        Log.i("ShrinkerTest", "exported video: " + mp4.length() + " bytes, " + kinds);
        assertTrue("video track " + kinds, kinds.toString().contains("video/avc"));
        assertTrue("sound track " + kinds, kinds.toString().contains("audio/mp4a"));
        for (int i = 0; i < 40 && workServiceInForeground(); i++) Thread.sleep(500);
        assertTrue("the service was left running", !workServiceInForeground());
    }

    @SuppressWarnings("deprecation")
    private boolean workServiceInForeground() {
        ActivityManager manager = (ActivityManager) device.getTargetContext().getSystemService(Context.ACTIVITY_SERVICE);
        for (ActivityManager.RunningServiceInfo running : manager.getRunningServices(50))
            if (running.service.getClassName().equals(WorkService.class.getName()) && running.foreground) return true;
        return false;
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
