import { Link } from "react-router-dom";
import { Button, Card, CardBody } from "@smartcity/ui";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Bienvenue</h1>
        <p className="mt-1 text-gray-500">
          Signalez un incident dans votre ville et suivez son traitement en temps réel.
        </p>
      </div>

      <Link to="/incidents/new">
        <Button size="lg" className="w-full">
          ➕ Signaler un incident
        </Button>
      </Link>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardBody>
            <p className="text-3xl font-bold text-blue-600">—</p>
            <p className="mt-1 text-sm text-gray-500">Incidents signalés</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-3xl font-bold text-green-600">—</p>
            <p className="mt-1 text-sm text-gray-500">Incidents résolus</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
