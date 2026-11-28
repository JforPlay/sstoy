import { AnimationMixer } from 'three';
import type { AnimationAction } from 'three';
import type { Object3D } from 'three';

/** Original skeletal animation, with one cancellable render loop per visible model. */
export class HousingMotion {
  private readonly mixer: AnimationMixer;
  private frame = 0;
  private previous = 0;
  private disposed = false;
  private action?:AnimationAction;
  private activity='';

  constructor(private readonly model: Object3D, private readonly draw: () => void, enabled = true, private readonly advance?:(delta:number)=>'idle'|'walk',private readonly settle?:()=>void) {
    this.mixer = new AnimationMixer(model);
    const clip = model.animations.find(c=>/_Idle_/i.test(c.name))??model.animations[0];
    if (clip) {
      this.action=this.mixer.clipAction(clip).play();this.activity=clip.name;
      this.mixer.update(0);
      this.settle?.();
      this.setEnabled(enabled);
    }
  }

  play(name:string):void{
    const clip=this.model.animations.find(c=>c.name===name);if(!clip||this.activity===name)return;
    const previous=this.action;this.action=this.mixer.clipAction(clip).reset().play();
    if(previous)this.action.crossFadeFrom(previous,.2,false);this.activity=name;
  }

  setEnabled(enabled: boolean): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0; this.previous = 0;
    if (enabled && !this.disposed && this.model.animations.length) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (time: number): void => {
    if (this.disposed) return;
    if (this.previous){
      const delta=Math.min((time-this.previous)/1000,.1),activity=this.advance?.(delta);
      if(activity){const clip=this.model.animations.find(c=>activity==='walk'?/_Walk_/i.test(c.name):/_Idle_/i.test(c.name));if(clip)this.play(clip.name);}
      this.mixer.update(delta);
      this.settle?.();
    }
    this.previous = time;
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    this.disposed = true;
    this.setEnabled(false);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
  }
}
