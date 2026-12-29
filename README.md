# Energy Wrapped

Your year in home energy as swipeable phone cards, from the data that Home Assistant already has.

![The cards with sample data](docs/cards.png)

The cards show the solar year, the sunniest day, the longest run without the grid, the most expensive hour, the biggest consumer and a summary. In January they show the year that just ended. Cards that your home has no sources for are left out.

The app only reads from Home Assistant and stores nothing.

## What you need

- Home Assistant with a configured **Energy dashboard**. Solar, grid, battery, price and devices come from its settings, and the currency from the general settings.
- For the most expensive hour: a price in the grid settings of the dashboard, either a sensor with the current price or a fixed amount. A sensor with the total costs is not enough.
- Docker, a Kubernetes cluster, or Node.js 24+.

The cards cover the time for which Home Assistant has hourly statistics of your sensors.

> [!WARNING]
> The app has no login. Anyone who can open it sees your numbers, so keep it inside your home network.

## 1. Create the access token

1. In Home Assistant, add a user under **Settings > People > Users**. It needs no administrator rights. "Can only log in from the local network" is fine if the app runs at home.
2. Log in as this user, open the profile at the bottom left, then **Security > Long-lived access tokens > Create token**.
3. Copy the token. Home Assistant shows it only once.

If a user with local access only cannot log in although you are at home, your browser probably uses a public IPv6 address. Open Home Assistant by its local IPv4 address instead, for example `http://192.168.1.10:8123`.

## 2. Start the app

### Docker Compose

Download [`compose.yaml`](compose.yaml) into an empty folder, and create a file `.env` next to it with the token:

```bash
HA_TOKEN=your-token
```

Change the address and the time zone in `compose.yaml`, then start it:

```bash
docker compose up -d
```

Open `http://<address of the machine>:3456` on your phone. The first load can take a few minutes. To update the app later, run `docker compose pull` and then `docker compose up -d`.

### Kubernetes

```bash
kubectl create namespace energy-wrapped
kubectl -n energy-wrapped create secret generic energy-wrapped --from-literal=HA_TOKEN=your-token
helm install energy-wrapped oci://ghcr.io/hameno/home-energy-wrapped/charts/energy-wrapped -n energy-wrapped -f my-values.yaml
```

`my-values.yaml` needs at least the address of Home Assistant and the host name for the ingress:

```yaml
homeAssistant:
  url: http://homeassistant.local:8123
timezone: Europe/Berlin
ingress:
  hosts:
    - host: wrapped.example.com
      paths:
        - path: /
          pathType: Prefix
# settings:            # see below
#   car: Wallbox
```

The chart brings the matching image. The ingress class is `traefik` unless you set `ingress.className`. All values are described in [`values.yaml`](charts/energy-wrapped/values.yaml).

### Node.js

Get the code, then:

```bash
npm ci
read -rsp 'Home Assistant token: ' HA_TOKEN && export HA_TOKEN
HA_URL=http://homeassistant.local:8123 npm start
```

## Settings

For Docker and Node.js these are environment variables. In the chart, `SETTINGS` is the value `settings`, as YAML.

| Variable | Meaning |
|----------|---------|
| `HA_URL` | Address of Home Assistant, for example `http://homeassistant.local:8123`. Required |
| `HA_TOKEN` or `HA_TOKEN_FILE` | The access token, or a file with it. A changed file is used within a few minutes, without a restart. Required |
| `TZ` | Time zone of the home, for example `Europe/Berlin` |
| `SETTINGS` | What the Energy dashboard cannot tell, as JSON. Optional |
| `PORT` | Default 3456 |

`SETTINGS` uses the names from the Energy dashboard, or statistic ids. Everything in it is optional:

```json
{
  "dailySolar": ["Roof"],
  "car": "Wallbox",
  "groups": { "heat pump": ["Compressor", "Fan"] }
}
```

- `dailySolar`: the solar sources for the solar year and the sunniest day. Without it, all of them. Useful if a source was added during the year.
- `car`: the device that charges the car. Without it, the car is part of the house.
- `groups`: devices that count as one.

## If something is missing

| What you see | What to do |
|--------------|------------|
| The access token is missing | Set `HA_TOKEN`, or check the file or the secret |
| Home Assistant rejected the access token | Create a new one. The app never tries a rejected token twice, because Home Assistant can ban an address after failed logins. A user with local access only is also rejected if the app does not run in your network |
| Home Assistant cannot be reached | Check `HA_URL`. The app tries again every five minutes. `homeassistant.local` often does not work inside containers: use the IP address |
| A card is missing | The Energy dashboard has no source for it, see [WRAP-12](specs/cards.md) |
| A setting has no effect | The log names every name that the Energy dashboard does not have |

## Development

To run your own changes in a container, build the image with `docker build -t energy-wrapped .` and set it as `image` in `compose.yaml`.

How the app behaves is described in [`specs/`](specs/README.md). A change starts there, then comes the test, then the code.

```bash
npm test
```

Every push to `main` runs the tests, builds the image for amd64 and arm64, and publishes the chart as `oci://ghcr.io/hameno/home-energy-wrapped/charts/energy-wrapped`, pinned to that image.

## License

[MIT](LICENSE). The font Gabarito has its own license, the SIL Open Font License 1.1.
