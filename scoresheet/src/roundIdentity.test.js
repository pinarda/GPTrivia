import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PlayerTable from './App';

test('Set as Creator in the second same-named column saves only that round', async () => {
  const originalFetch = global.fetch;
  const originalSocket = global.WebSocket;
  const date = '2026-03-12';
  const rounds = [
    { id: 23, round_number: 1, date, title: 'Shared', creator: 'Megan', score_alex: 8 },
    { id: 15, round_number: 2, date, title: 'Shared', creator: 'Jenny', score_alex: 5 },
  ];
  const saves = [];
  global.WebSocket = undefined;
  global.fetch = async (url, options) => {
    let payload = {};
    if (url.includes('scoresheet-bootstrap')) {
      payload = { selected_date: date, dates: [date], rounds, creator_options: ['Alex', 'Megan', 'Jenny'] };
    } else if (url.includes('scoresheet-presentation-meta')) {
      payload = {
        selected_presentation: {
          player_list: { score_alex: 'score_alex' },
          round_names: ['Shared', 'Shared'],
          creator_list: ['Megan', 'Jenny'],
          host: 'Alex',
          scorekeeper: 'Alex',
        },
      };
    } else if (url.endsWith('/save_scores/')) {
      saves.push(JSON.parse(options.body));
    }
    return { ok: true, json: async () => payload };
  };

  try {
    render(<PlayerTable />);
    await screen.findAllByDisplayValue('Shared');
    const cells = document.querySelectorAll('td[contenteditable="true"]');
    expect(Array.from(cells, cell => cell.textContent)).toEqual(['8', '5']);
    fireEvent.contextMenu(cells[1], { clientX: 100, clientY: 100 });
    expect(await screen.findByText(/Alex.*R2: Shared/)).toBeTruthy();
    fireEvent.click(screen.getByText('Set as Creator'));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].round_updates).toEqual([{ id: 15, fields: { creator: 'Alex', score_alex: null } }]);
    expect(saves[0].presentation_updates).toEqual({ creator_list: ['Megan', 'Alex'] });
    expect(Array.from(cells, cell => cell.textContent)).toEqual(['8', '']);
  } finally {
    global.fetch = originalFetch;
    global.WebSocket = originalSocket;
  }
});
