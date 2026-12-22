import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { GameComponent } from './game.component';

describe('GameComponent', () => {
  let component: GameComponent;
  let fixture: ComponentFixture<GameComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(GameComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ends an unattempted shot after 15 seconds and advances exactly one turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    expect(game.currentTeam).toBe(1);
    tick(14999);
    expect(game.currentTeam).toBe(1);
    tick(1);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    tick(1000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('does not expire an airborne shot at the preparation deadline', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    tick(14000);
    game.chargePower = 18;
    game.shoot();
    tick(1000);
    expect(game.currentTeam).toBe(1);
    expect(game.shotInProgress).toBeTrue();
    tick(4000);
    expect(game.currentTeam).toBe(2);
    game.ngOnDestroy();
  }));

  it('a defender jump blocks a nearby release and counts the shot once', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.defenderJumpUntil = Date.now() + 500;
    game.shoot();
    game.ball.x = 160;
    game.ball.y = 465;
    game.checkDefenderBlock();
    tick(500);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    expect(game.shotInProgress).toBeFalse();
    tick(4000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('a pursuing defender blocks at his current position rather than his starting position', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.defenderX = 260;
    game.defenderJumpUntil = Date.now() + 500;
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 280;
    game.ball.y = 465;
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeTrue();
    tick(500);
    game.ngOnDestroy();
  }));

  it('ignores a release after the 15-second shot clock has already advanced the turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startCharge();
    tick(15000);
    game.stopCharge();
    expect(game.currentTeam).toBe(2);
    expect(game.shotInProgress).toBeFalse();
    expect(game.team2Players[0].shots).toBe(0);
    game.ngOnDestroy();
  }));

  it('draws the matching black-shirt defender jumping in front of the shooter', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_jump.png';
    await defender.decode();
    game.defenderImages.jump = defender;
    const draw = spyOn(game.ctx, 'drawImage');
    game.defenderJumpUntil = Date.now() + 1000;
    game.drawDefender(720);
    const call = draw.calls.mostRecent().args;
    expect(call[0]).toBe(game.defenderImages.jump);
    expect(call[1] as number).toBeGreaterThan(100);
    expect(call[1] as number).toBeLessThan(300);
    expect(call[4] as number).toBeLessThan(320);
  });

  it('keeps the active shot clock when a stale nextTurn callback arrives', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.nextTurn();
    tick(15000);
    expect(game.currentTeam).toBe(2);
    game.ngOnDestroy();
  }));

  it('advances after a scored ball stops at the hoop instead of waiting for a bounce', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(3);
    tick(2000);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    tick(4000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('awards three points for a make from the untouched starting spot even without a top exit', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.ballExitedTop = false;
    game.checkBasket();
    expect(game.team1Points).toBe(3);
    expect(game.team1Players[0].points).toBe(3);
    tick(4000);
    game.ngOnDestroy();
  }));

  it('awards two points after the shooter walks closer even if the ball exits the top', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.25);
    game.stopMove(1);
    expect(game.playerX).toBeGreaterThan(20);
    game.chargePower = 18;
    game.shoot();
    game.ballExitedTop = true;
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(2);
    expect(game.team1Players[0].points).toBe(2);
    tick(4000);
    game.ngOnDestroy();
  }));

  it('does not award points for a missed shot after movement', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.25);
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 300;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(0);
    expect(game.team1Players[0].points).toBe(0);
    tick(5000);
    game.ngOnDestroy();
  }));

  it('keeps a moved shot worth two after returning to start and restores three next turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.5);
    game.startMove(-1);
    game.updateMovement(0.5);
    expect(game.playerX).toBe(20);
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(2);
    tick(4000);
    expect(game.availablePoints).toBe(3);
    game.ngOnDestroy();
  }));

  it('stops the shooter at the defender while the defender keeps hands down', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.startMove(1);
    game.updateMovement(1);
    expect(game.playerX).toBeLessThanOrEqual(110);
    expect(game.hasPassedDefender).toBeFalse();
    game.ngOnDestroy();
  }));

  it('moves with a held on-screen right button and stops when released', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    const right = fixture.nativeElement.querySelector('[aria-label="Move right"]') as HTMLButtonElement;
    expect(right).not.toBeNull();
    right.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    game.updateMovement(0.25);
    expect(game.playerX).toBeGreaterThan(20);
    right.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    const stoppedAt = game.playerX;
    game.updateMovement(0.25);
    expect(game.playerX).toBe(stoppedAt);
    game.ngOnDestroy();
  }));

  it('places both movement buttons beneath the left-hand power control', () => {
    const root = fixture.nativeElement as HTMLElement;
    const power = root.querySelector('img[src="assets/powerButton.png"]')!.closest('button')!;
    const left = root.querySelector('[aria-label="Move left"]')!;
    const right = root.querySelector('[aria-label="Move right"]')!;
    expect(left.getBoundingClientRect().top).toBeGreaterThan(power.getBoundingClientRect().bottom);
    expect(left.getBoundingClientRect().top).toBeLessThan(window.innerHeight / 2);
    expect(right.getBoundingClientRect().right).toBeLessThan(window.innerWidth / 2);
  });

  it('lets desktop players move with the arrow keys', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.userInteracted = true;
    game.keyDown(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    game.updateMovement(0.25);
    expect(game.playerX).toBeGreaterThan(20);
    game.keyUp(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    const stoppedAt = game.playerX;
    game.updateMovement(0.25);
    expect(game.playerX).toBe(stoppedAt);
    game.ngOnDestroy();
  }));

  it('shows the shot value changing from three to two after movement', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    fixture.detectChanges();
    const value = fixture.nativeElement.querySelector('.shot-value') as HTMLElement;
    expect(value).not.toBeNull();
    expect(value.textContent).toContain('3 PT');
    game.startMove(1);
    game.updateMovement(0.25);
    fixture.detectChanges();
    expect(value.textContent).toContain('2 PT');
    game.ngOnDestroy();
  }));

  it('keeps the charging ball in the moving shooter’s hands', fakeAsync(() => {
    const game = component as any;
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_2 = image;
    game.gameCanvas.nativeElement.width = 1300;
    game.gameCanvas.nativeElement.height = 720;
    spyOn(game.ctx, 'drawImage');
    spyOn(window, 'requestAnimationFrame');
    game.resetBallForNextShot();
    game.charging = true;
    game.playerState = 'player_2';
    game.startMove(1);
    game.lastTimestamp = 1000;
    game.draw(1016);
    expect(game.ball.x).toBeCloseTo(game.getChargingBallPosition(720).x, 1);
    game.ngOnDestroy();
  }));

  it('lets the shooter pass while the defender is raising his hands', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 950;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.playerX).toBeGreaterThan(110);
    expect(game.hasPassedDefender).toBeTrue();
    game.ngOnDestroy();
  }));

  it('also allows passing while hands are up or lowering', fakeAsync(() => {
    const game = component as any;
    for (const phase of [1200, 1850]) {
      game.resetBallForNextShot();
      game.turnStartedAt = Date.now() - phase;
      game.startMove(1);
      game.updateMovement(1);
      expect(game.hasPassedDefender).toBeTrue();
    }
    game.ngOnDestroy();
  }));

  it('makes the defender chase after the shooter passes him', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 1200;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.hasPassedDefender).toBeTrue();
    game.updateMovement(1);
    expect(game.defenderX).toBeGreaterThan(140);
    expect(game.defenderX).toBeLessThan(game.playerX);
    game.ngOnDestroy();
  }));

  it('does not let the shooter cross back through an idle defender', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 1200;
    game.startMove(1);
    game.updateMovement(1);
    game.updateMovement(1);
    const defenderBefore = game.defenderX;
    game.turnStartedAt = Date.now();
    game.startMove(-1);
    game.updateMovement(2);
    expect(game.playerX).toBeGreaterThan(defenderBefore - 30);
    expect(game.defenderX).toBeGreaterThanOrEqual(140);
    game.ngOnDestroy();
  }));

  it('turns the defender sprite toward the shooter after a pass', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_idle.png';
    await defender.decode();
    game.defenderImages.idle = defender;
    game.turnStartedAt = Date.now();
    game.playerX = 300;
    game.hasPassedDefender = true;
    const scale = spyOn(game.ctx, 'scale').and.callThrough();
    game.drawDefender(720);
    expect(scale).toHaveBeenCalledWith(-1, 1);
  });

  it('shows raised arms while the defender is preparing to jump', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_jump.png';
    await defender.decode();
    game.defenderImages.jump = defender;
    game.turnStartedAt = Date.now() - 950;
    const draw = spyOn(game.ctx, 'drawImage');
    game.drawDefender(720);
    expect(draw.calls.mostRecent().args[0]).toBe(defender);
  });

  it('blends between lowered and raised hands during the transition', async () => {
    const game = component as any;
    const idle = new Image();
    const jump = new Image();
    idle.src = 'assets/defender_idle.png';
    jump.src = 'assets/defender_jump.png';
    await Promise.all([idle.decode(), jump.decode()]);
    game.defenderImages.idle = idle;
    game.defenderImages.jump = jump;
    game.turnStartedAt = Date.now() - 950;
    const draw = spyOn(game.ctx, 'drawImage');
    game.drawDefender(720);
    expect(draw.calls.allArgs().map((args: unknown[]) => args[0])).toContain(idle);
    expect(draw.calls.allArgs().map((args: unknown[]) => args[0])).toContain(jump);
  });

  it('does not block a shot when the defender is not jumping', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 160;
    game.ball.y = 465;
    game.turnStartedAt = Date.now();
    game.defenderJumpUntil = 0;
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeFalse();
    expect(game.shotInProgress).toBeTrue();
    game.ngOnDestroy();
  }));

  it('ends the match after the twentieth attempt expires', fakeAsync(() => {
    const game = component as any;
    game.shotCount = 19;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    tick(15000);
    expect(game.showMatchEnd).toBeTrue();
    expect(game.team2Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('cancels a delayed computer shot if the team has already changed', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.computerShoots();
    game.nextTurn(true);
    tick(1000);
    expect(game.currentTeam).toBe(1);
    expect(game.shotInProgress).toBeFalse();
    game.ngOnDestroy();
  }));
});
