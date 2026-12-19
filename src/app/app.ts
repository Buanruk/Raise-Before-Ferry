import { Component, HostListener, inject } from '@angular/core';
import { EndingScreenComponent } from './components/ending-screen/ending-screen.component';
import { GameSceneComponent } from './components/game-scene/game-scene.component';
import { IntroStoryComponent } from './components/intro-story/intro-story.component';
import { JumpscareOverlayComponent } from './components/jumpscare-overlay/jumpscare-overlay.component';
import { TitleScreenComponent } from './components/title-screen/title-screen.component';
import { GameEngineService } from './services/game-engine.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    TitleScreenComponent,
    IntroStoryComponent,
    GameSceneComponent,
    JumpscareOverlayComponent,
    EndingScreenComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly engine = inject(GameEngineService);

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.code === 'Space' && this.engine.phase() === 'playing') {
      event.preventDefault();
      if (!event.repeat) {
        this.engine.triggerRaiseGangplank();
      }
    }
  }
}
