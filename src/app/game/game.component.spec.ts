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
    expect(game.team1Points).toBe(2);
    tick(2000);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    tick(4000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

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
