import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { StartScreenComponent } from './start-screen.component';

describe('StartScreenComponent', () => {
  let component: StartScreenComponent;
  let fixture: ComponentFixture<StartScreenComponent>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    await TestBed.configureTestingModule({
      imports: [StartScreenComponent],
      providers: [{ provide: Router, useValue: router }]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(StartScreenComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows one 1 vs 1 match button and only Medium and Hard difficulty choices, defaulting to Medium', () => {
    const panel = fixture.nativeElement.querySelector('.menu-panel') as HTMLElement;
    const buttons = Array.from(panel.querySelectorAll('button'));
    const matchButtons = buttons.filter(button => /^(1 vs 1|Start Match|Play vs Computer)$/.test(button.textContent?.trim() ?? ''));
    const difficulty = panel.querySelector('#difficulty') as HTMLSelectElement;

    expect(matchButtons.map(button => button.textContent?.trim())).toEqual(['1 vs 1']);
    expect(Array.from(difficulty.options).map(option => [option.value, option.text])).toEqual([
      ['medium', 'Medium'], ['hard', 'Hard']
    ]);
    expect(difficulty.value).toBe('medium');
  });

  it('starts a computer match on Medium from the 1 vs 1 button', () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());

    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim() === '1 vs 1');
    button!.click();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/game'], {
      state: { playWithComputer: true, difficulty: 'medium' }
    });
  });

  it('passes the selected Hard difficulty to the computer match', () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());

    const difficulty = fixture.nativeElement.querySelector('#difficulty') as HTMLSelectElement;
    difficulty.value = 'hard';
    difficulty.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim() === '1 vs 1');
    button!.click();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/game'], {
      state: { playWithComputer: true, difficulty: 'hard' }
    });
  });
});
