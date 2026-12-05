import { AD_FORMAT, AD_METHOD, SCENARIO, SCENARIOS, createMockError } from './utils.mjs';

const JSON_INDENT = 2;
const CLI_COMMAND = Object.freeze({ DEMO: '--demo', HELP: '--help' });

export class AdsMockCli {
  _createMock;

  constructor(createMock) {
    this._createMock = createMock;
  }

  async run(argumentsList) {
    const { command, scenario } = this._parseArguments(argumentsList);

    if (command === CLI_COMMAND.DEMO) {
      await this._runDemo(scenario);

      return;
    }

    this._printHelp();
  }

  _parseArguments(argumentsList) {
    const [command, scenario = SCENARIO.SUCCESS, ...extraArguments] = argumentsList;

    if (command === CLI_COMMAND.DEMO && extraArguments.length === 0) {
      return { command, scenario };
    }

    if (command === CLI_COMMAND.HELP || command === undefined) {
      return { command: CLI_COMMAND.HELP };
    }

    throw createMockError('unknown arguments; use --help');
  }

  async _runDemo(scenario) {
    const mock = this._createMock({ scenario });

    try {
      await this._runAdFlow(mock, scenario);
    } catch (error) {
      console.log(error.message);
    } finally {
      mock.dispose();
    }

    console.log(JSON.stringify({ scenario, calls: mock.getCalls() }, null, JSON_INDENT));
  }

  async _runAdFlow(mock, scenario) {
    const supported = await mock.bridge.supportsAsync(AD_METHOD.SHOW);

    if (!supported) {
      return;
    }

    const availability = await mock.bridge.send(AD_METHOD.CHECK, { ad_format: AD_FORMAT.REWARD });

    if (!availability.result) {
      return;
    }

    await this._showAd(mock, scenario);
  }

  async _showAd(mock, scenario) {
    const showing = mock.bridge.send(AD_METHOD.SHOW, { ad_format: AD_FORMAT.REWARD });

    if (scenario === SCENARIO.PENDING) {
      console.log('Before completion:', JSON.stringify(mock.getShowCalls(), null, JSON_INDENT));
      mock.completeNextShow();
    }

    await showing;
  }

  _printHelp() {
    console.log('Usage: node scripts/ads/ads-mock.mjs --demo [' + SCENARIOS.join('|') + ']');
    console.log('Import AdsMock to test the real ad handler in your game.');
  }
}
