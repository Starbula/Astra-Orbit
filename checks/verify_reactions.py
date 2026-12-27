"""Exercise the painter alone, without triggering gestures or changing rapport."""
import json
from verify_support import js, shutdown, start


def check_reactions():
    # Draw only the effects so any pixel in the protected face area is a failure.
    kinds = ["cheer", "blanket", "cocoa", "medal", "wish", "splash",
             "storm", "freeze", "boo", "gust", "flick"]
    for kind in kinds:
        js("const kind=" + json.dumps(kind) + ";" + """
          const canvas=document.createElement('canvas');
          canvas.width=canvas.height=440;
          const c=canvas.getContext('2d',{willReadFrequently:true});
          c.translate(220,220);
          c.globalAlpha=.8;
          for(const r of [20,61,100]){
            let frames=new Set();
            for(let frame=0;frame<=60;frame++){
              c.clearRect(-220,-220,440,440);
              StarReactions.paint(c,kind,r,frame/60,'#cc94fc');
              const transform=c.getTransform();
              if(c.globalAlpha!==.8||transform.a!==1||transform.d!==1||
                 transform.e!==220||transform.f!==220||transform.b||transform.c)
                throw Error(kind+' affected the next frame');
              const face=c.getImageData(220-.52*r,220-.4*r,1.04*r,.8*r).data;
              for(let i=3;i<face.length;i+=4){
                if(face[i])throw Error(kind+' overlapped face at '+r+'px, frame '+frame);
              }
              if(frame%15===0){
                const image=c.getImageData(0,0,440,440).data;
                let pixels=0;
                for(let i=3;i<image.length;i+=4)pixels+=image[i];
                if(pixels)frames.add(pixels);
              }
            }
            if(frames.size<2)throw Error(kind+' did not animate at '+r+'px');
          }
        """)
    print("PASS 11 reactions, 3 sizes, 61 frames each, face clearance and canvas state")


if __name__ == "__main__":
    start()
    try:
        check_reactions()
    finally:
        shutdown()
